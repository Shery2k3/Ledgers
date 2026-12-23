import { after, NextRequest, NextResponse } from "next/server";
import { publishChangelogs } from "./changelogs";
import { MongoClient, MongoServerError } from "mongodb";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { validate } from "../../backup";
import { classify } from "../../quick/provider";

export const runtime = "nodejs";
const maxAge = 30 * 86400;
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const token = () => randomBytes(32).toString("hex");
const hash = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 },
      (err, result) => (err ? reject(err) : resolve(result)),
    ),
  );
type User = {
  _id: string;
  email: string;
  salt: string;
  password: string;
  cacheKey: string;
  recoveryHash?: string;
  epoch?: number;
};
type Login = { _id: string; owner: string; expires: Date; epoch?: number };
type Snapshot = { id: string; at: string; data: string };
type Ledger = {
  _id: string;
  version: number;
  mutation: string;
  data: string;
  history: Snapshot[];
};
let client: MongoClient | undefined;
let indexes: Promise<unknown> | undefined;
let published: Promise<void> | undefined;
function database() {
  client ??= new MongoClient(process.env.MONGODB_URI!, {
    maxPoolSize: 8,
    serverSelectionTimeoutMS: 7000,
  });
  return client.db("ledgers");
}
async function store() {
  const db = database();
  const users = db.collection<User>("users"),
    sessions = db.collection<Login>("sessions"),
    ledgers = db.collection<Ledger>("ledgers"),
    limits = db.collection<{ _id: string; count: number; expires: Date }>(
      "limits",
    );
  indexes ??= Promise.all([
    users.createIndex({ email: 1 }, { unique: true }),
    sessions.createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
    limits.createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
  ]).catch((e) => {
    indexes = undefined;
    throw e;
  });
  await indexes;
  return { users, sessions, ledgers, limits };
}
function reply(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
}
const fail = (error: string, status: number) => reply({ error }, status);
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  const local =
    /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host || "") && !process.env.VERCEL;
  if (
    (origin !== "https://" + host && !(local && origin === "http://" + host)) ||
    req.headers.get("content-type") !== "application/json" ||
    req.headers.get("x-ledgers") !== "1"
  )
    return fail("Invalid request origin.", 403);
  const cookieName = local
    ? "ledgers-session-" + host?.split(":")[1]
    : "__Host-ledgers";
  function sessionCookie(res: NextResponse, value: string) {
    res.cookies.set(cookieName, value, {
      httpOnly: true,
      sameSite: "strict",
      secure: !local,
      path: "/",
      maxAge: value ? maxAge : 0,
    });
    return res;
  }
  if (Number(req.headers.get("content-length")) > 2200000)
    return fail("Request too large.", 413);
  const body = await req.json().catch(() => null);
  if (!body || Array.isArray(body) || typeof body.action !== "string")
    return fail("Invalid request.", 400);
  const { action } = body;
  if (!process.env.MONGODB_URI)
    return action === "session"
      ? reply({ user: null })
      : fail("Cloud accounts are not configured on this server.", 503);
  // Guest launches check the session too. Keep publication off the login and
  // sync paths, and allow the next request to retry after a database outage.
  if (!published)
    after(async () => {
      try {
        published ??= publishChangelogs(database());
        await published;
      } catch {
        published = undefined;
        console.error("Could not publish Ledgers release notes.");
      }
    });
  const session = req.cookies.get(cookieName)?.value;
  if (!session && action === "session") return reply({ user: null });
  try {
    const { users, sessions, ledgers, limits } = await store();
    if (
      ["login", "register", "issueRecovery", "resetPassword"].includes(action)
    ) {
      const email =
        typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      const password = body.password;
      if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        email.length > 254 ||
        typeof password !== "string" ||
        password.length < 12 ||
        password.length > 128
      )
        return fail(
          "Use a valid email and a password of 12–128 characters.",
          400,
        );
      const window = Math.floor(Date.now() / 600000);
      const ip = process.env.VERCEL
        ? req.headers.get("x-vercel-forwarded-for") || "unknown"
        : "local";
      for (const [key, max] of [
        ["email:" + email, 12],
        ["ip:" + ip, 45],
      ] as const) {
        const bucket = await limits.findOneAndUpdate(
          { _id: digest(key + ":" + window) },
          {
            $inc: { count: 1 },
            $setOnInsert: { expires: new Date((window + 1) * 600000) },
          },
          { upsert: true, returnDocument: "after" },
        );
        if (!bucket || bucket.count > max)
          return fail("Too many attempts. Try again in ten minutes.", 429);
      }
      if (action === "resetPassword") {
        const code =
          typeof body.recovery === "string"
            ? body.recovery.replace(/[-\s]/g, "").toLowerCase()
            : "";
        const invalid = () =>
          fail(
            "Check your email and recovery code. Codes can only be used once.",
            400,
          );
        if (!/^[a-f0-9]{32}$/.test(code)) return invalid();
        const recoveryHash = digest(code);
        const salt = token();
        // Consume the code and invalidate prior sessions in the same write.
        // Keep the account ID and device encryption key intact.
        const changed = await users.updateOne(
          { email, recoveryHash },
          {
            $set: {
              salt,
              password: (await hash(password, salt)).toString("hex"),
            },
            $unset: { recoveryHash: "" },
            $inc: { epoch: 1 },
          },
        );
        return changed.matchedCount ? reply({ ok: true }) : invalid();
      }
      let user = await users.findOne({ email });
      if (action === "register") {
        if (user)
          return fail("Could not create this account. Try signing in.", 409);
        const salt = token();
        user = {
          _id: token(),
          email,
          salt,
          password: (await hash(password, salt)).toString("hex"),
          cacheKey: token(),
        };
        try {
          await users.insertOne(user);
        } catch (e) {
          if (e instanceof MongoServerError && e.code === 11000)
            return fail("Could not create this account. Try signing in.", 409);
          throw e;
        }
      } else {
        const derived = await hash(password, user?.salt ?? token());
        if (
          !user ||
          !timingSafeEqual(Buffer.from(user.password, "hex"), derived)
        )
          return fail("Incorrect email or password.", 401);
      }
      if (action === "issueRecovery") {
        const active =
          session &&
          (await sessions.findOne({
            _id: digest(session),
            owner: user._id,
            expires: { $gt: new Date() },
          }));
        if (
          !active ||
          body.expected !== user._id ||
          (active.epoch ?? 0) !== (user.epoch ?? 0)
        )
          return fail("Please sign in again.", 401);
        const recovery = randomBytes(16).toString("hex");
        const saved = await users.updateOne(
          { _id: user._id, salt: user.salt },
          { $set: { recoveryHash: digest(recovery) } },
        );
        if (!saved.matchedCount) return fail("Please sign in again.", 401);
        return reply({ recovery: recovery.match(/.{4}/g)!.join("-") });
      }
      const value = token();
      const expires = new Date(Date.now() + maxAge * 1000);
      if (session) await sessions.deleteOne({ _id: digest(session) });
      await sessions.insertOne({
        _id: digest(value),
        owner: user._id,
        epoch: user.epoch ?? 0,
        expires,
      });
      return sessionCookie(
        reply({
          user: {
            id: user._id,
            email: user.email,
            key: user.cacheKey,
            expires: expires.getTime(),
          },
        }),
        value,
      );
    }
    const login = session
      ? await sessions.findOne({
          _id: digest(session),
          expires: { $gt: new Date() },
        })
      : null;
    if (!login)
      return action === "session"
        ? reply({ user: null })
        : fail("Please sign in again.", 401);
    const owner = login.owner;
    const user = await users.findOne(
      { _id: owner },
      { projection: { email: 1, cacheKey: 1, epoch: 1 } },
    );
    if (!user || (user.epoch ?? 0) !== (login.epoch ?? 0))
      return action === "session"
        ? reply({ user: null })
        : fail("Please sign in again.", 401);
    if (action === "session") {
      return reply({
        user: user
          ? {
              id: owner,
              email: user.email,
              key: user.cacheKey,
              expires: login.expires.getTime(),
            }
          : null,
      });
    }
    // The cookie alone selects the owner. This check rejects a stale tab after a user switch.
    if (body.expected !== owner)
      return fail("The signed-in account changed.", 403);
    if (action === "interpret") {
      const account = process.env.CLOUDFLARE_ACCOUNT_ID;
      const key = process.env.CLOUDFLARE_AI_TOKEN;
      if (!account || !key)
        return fail(
          "Online help isn't configured. Use Manual or try another phrase.",
          503,
        );
      if (
        typeof body.text !== "string" ||
        !body.text.trim() ||
        body.text.length > 300
      )
        return fail("Use a shorter description.", 400);
      for (const [scope, duration, max] of [
        [owner, 600000, 12],
        ["daily", 86400000, 800],
      ] as const) {
        const window = Math.floor(Date.now() / duration);
        const bucket = await limits.findOneAndUpdate(
          { _id: digest("quick:" + scope + ":" + window) },
          {
            $inc: { count: 1 },
            $setOnInsert: { expires: new Date((window + 1) * duration) },
          },
          { upsert: true, returnDocument: "after" },
        );
        if (!bucket || bucket.count > max)
          return fail("Online limit reached. Continue on device.", 429);
      }
      try {
        const hint = await classify(body.text, account, key);
        return hint
          ? reply({ hint })
          : fail("I couldn't determine the transaction. Try Manual.", 422);
      } catch {
        return fail("Online help is unavailable. Continue on device.", 503);
      }
    }
    if (action === "logout") {
      await sessions.deleteOne({ _id: login._id, owner });
      return sessionCookie(reply({ ok: true }), "");
    }
    const ledger = await ledgers.findOne(
      { _id: owner },
      action === "read" ? { projection: { "history.data": 0 } } : {},
    );
    const version = ledger?.version ?? 0;
    if (action === "read") {
      return reply({
        version,
        mutation: ledger?.mutation,
        data: body.version === version ? undefined : ledger?.data,
        history: ledger?.history.map(({ id, at }) => ({ id, at })) || [],
      });
    }
    if (action === "backup") {
      const backup = ledger?.history.find((x) => x.id === body.id);
      return backup
        ? reply({ data: backup.data })
        : fail("Backup not found.", 404);
    }
    if (action !== "write" && action !== "snapshot")
      return fail("Unknown action.", 400);
    if (
      !Number.isSafeInteger(body.version) ||
      typeof body.mutation !== "string" ||
      !/^[\da-f-]{36}$/.test(body.mutation)
    )
      return fail("Invalid version.", 400);
    if (ledger?.mutation === body.mutation) return reply({ version });
    const conflict = () =>
      fail(
        "Another device saved changes. Review both copies before continuing.",
        409,
      );
    if (body.version !== version) return conflict();
    let data: string;
    if (action === "snapshot") {
      if (!ledger) return fail("Sync the ledger first.", 400);
      data = ledger.data;
    } else {
      try {
        data = JSON.stringify(validate(body.book));
      } catch {
        return fail("Invalid ledger. Local data remains on this device.", 400);
      }
      if (Buffer.byteLength(data) > 1800000)
        return fail(
          "Ledger exceeds the current cloud size limit. Download a backup.",
          413,
        );
    }
    const at = new Date().toISOString();
    const history = ledger?.history || [];
    if (
      ledger &&
      (action === "snapshot" ||
        !history.length ||
        history[0].at.slice(0, 10) !== at.slice(0, 10) ||
        body.preserve === true)
    ) {
      history.unshift({ id: token(), at, data: ledger.data });
    }
    const next = {
      _id: owner,
      version: version + 1,
      mutation: body.mutation,
      data,
      history: history.slice(0, 5),
    };
    if (ledger) {
      const updated = await ledgers.replaceOne({ _id: owner, version }, next);
      if (!updated.matchedCount) return conflict();
    } else {
      try {
        await ledgers.insertOne(next);
      } catch (e) {
        if (e instanceof MongoServerError && e.code === 11000)
          return conflict();
        throw e;
      }
    }
    return reply({ version: next.version });
  } catch {
    return fail(
      "Cloud temporarily unavailable. Your local data is unchanged.",
      503,
    );
  }
}
