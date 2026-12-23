import { MongoMemoryServer } from "mongodb-memory-server-core";
import { MongoClient } from "mongodb";
import releases from "../app/releases.json" with { type: "json" };
import next from "next";
import http from "node:http";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
const db = await MongoMemoryServer.create({
  instance: { ip: "127.0.0.1", launchTimeout: 90000 },
});
process.env.MONGODB_URI = db.getUri();
const app = next({ dev: false, hostname: "127.0.0.1" });
let browser, server;
try {
  await app.prepare();
  let slow = false;
  const handler = app.getRequestHandler();
  const nextWorker = (await readFile("public/sw.js", "utf8")).replace(
    'const version="',
    'const version="next-',
  );
  let upgrade = false;
  server = http.createServer((req, res) => {
    if (upgrade && req.url === "/sw.js") {
      res.writeHead(200, {
        "Content-Type": "text/javascript",
        "Cache-Control": "no-store",
      });
      return res.end(nextWorker);
    }
    if (slow && req.url === "/api/cloud")
      setTimeout(() => handler(req, res), 5000);
    else handler(req, res);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = "http://127.0.0.1:" + server.address().port;
  browser = await chromium.launch({ channel: "chrome" });
  const errors = [];
  async function profile() {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", (d) => {
      if (d.type() !== "confirm") console.log(d.message());
      d.accept();
    });
    p.setDefaultTimeout(16000);
    await p.goto(url);
    await p.getByRole("button", { name: "Got it", exact: true }).click();
    await p.getByText("Available balance").waitFor();
    return p;
  }
  const p = await profile();
  const mongo = new MongoClient(db.getUri());
  try {
    const notes = mongo.db("ledgers").collection("changelogs");
    for (let i = 0; i < 50 && !(await notes.countDocuments()); i++)
      await new Promise((resolve) => setTimeout(resolve, 100));
    assert.deepEqual(await notes.findOne({ _id: releases[0].version }), {
      _id: releases[0].version,
      ...releases[0],
    });
  } finally {
    await mongo.close();
  }
  const click = (p, name) =>
    p.getByRole("button", { name, exact: true }).click();
  const settings = async (p) => {
    await click(p, "Settings");
    await click(p, "Account & sync");
  };
  const expense = async (p, n) => {
    await click(p, "Add transaction");
    await p.getByLabel("Amount (PKR)").fill(n);
    await click(p, "Save transaction");
    await p.locator("dialog").waitFor({ state: "hidden" });
  };
  const password = randomUUID(),
    email = "owner@example.test";
  async function enter(p, email, create, link = false, guest = true) {
    if (guest) {
      await click(p, "Settings");
      await click(p, "Sign in or create account");
    }
    if (create) await click(p, "Create an account");
    await p.getByLabel("Email", { exact: true }).fill(email);
    await p.getByLabel("Password", { exact: true }).fill(password);
    if (link) await p.getByLabel(/Link this device/).check();
    await click(p, create ? "Create account" : "Sign in");
    await p.locator("header").getByText("Synced").waitFor();
  }
  const api = async (p, body) => {
    const r = await p.request.post(url + "/api/cloud", {
      headers: {
        Origin: url,
        "X-Ledgers": "1",
        "Content-Type": "application/json",
      },
      data: body,
    });
    return { code: r.status(), ...(await r.json()) };
  };
  await p.getByRole("button", { name: /Import MyMoney/ }).click();
  const csv = [
    "TIME,TYPE,AMOUNT,CATEGORY,ACCOUNT,NOTES",
    '"Dec 01, 2026 12:00 AM",(+) Income,100,Opening Balance,Card,Opening',
    '"Dec 05, 2026 1:01 PM",(-) Expense,600,Social,Card,Chai',
  ];
  await p.locator("input[type=file]").setInputFiles({
    name: "sample.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv.join("\n")),
  });
  await click(p, "Import 2 rows");
  await p.getByText("Migration complete").waitFor();
  await p.getByRole("button", { name: /Chai/ }).click();
  await click(p, "Edit");
  await p.getByLabel("Amount (PKR)").fill("625.25");
  await click(p, "Save changes");
  await p.getByText("Changes saved").waitFor();
  await enter(p, email, true, true);
  await p.reload();
  await p.locator("header").getByText("Synced").waitFor();
  assert.equal(await p.locator("h2").innerText(), "−Rs 525");
  const owner = (await api(p, { action: "session" })).user.id;
  // Keep this suite offline even when a developer has configured real keys.
  process.env.CLOUDFLARE_ACCOUNT_ID = "fixture";
  process.env.CLOUDFLARE_AI_TOKEN = "fixture";
  const originalFetch = globalThis.fetch;
  const prompts = [];
  globalThis.fetch = async (url, init) => {
    if (!String(url).startsWith("https://api.cloudflare.com/"))
      return originalFetch(url, init);
    prompts.push(JSON.parse(init.body).messages[1].content);
    return Response.json({
      result: { response: { intent: "expense", category: "Food" } },
    });
  };
  try {
    await click(p, "Quick Add");
    await p.getByLabel("What happened?").fill("Nayab 450 Card");
    await p.getByText("Try online help").click();
    assert.deepEqual(prompts, []);
    await click(p, "Send for suggestion");
    await click(p, "Review transaction");
    assert.equal(await p.getByLabel("Amount (PKR)").inputValue(), "450");
    assert.equal(prompts.length, 1);
    assert.match(prompts[0], /^nayab 450 account\d+$/);
    await click(p, "Close");
    assert.equal(
      (await api(p, { action: "interpret", text: "hi", expected: "different" }))
        .code,
      403,
    );
    console.log(
      "Opt-in classification, local amount and account masking passed",
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
  const read = { action: "read", expected: owner, version: 0 };
  const first = await api(p, read);
  assert.equal(JSON.parse(first.data).entries[1].cash, -62525);
  assert.equal(JSON.parse(first.data).entries[1].source[2], "600");
  assert.equal(JSON.parse(first.data).entries[1].category, "Tea");
  const cookie = (await p.context().cookies()).find((c) =>
    c.name.startsWith("ledgers-session-"),
  );
  assert.ok(cookie.httpOnly && cookie.expires > Date.now() / 1000);
  await settings(p);
  await click(p, "Back up to cloud");
  await p
    .getByRole("button", { name: /Restore ·/ })
    .first()
    .waitFor();
  await click(p, "Close");
  console.log("Local migration, precision, session reload and backup passed");
  await click(p, "Settings");
  await p.getByLabel("Show paisa").check();
  const quick = p.getByLabel("Quick open on this device");
  await quick.click();
  await p.locator("#quickHelp").waitFor();
  await p
    .locator('input[aria-label="Quick open on this device"]:checked:enabled')
    .waitFor();
  await click(p, "Close");
  slow = true;
  const start = Date.now();
  await p.reload({ waitUntil: "domcontentloaded" });
  await p
    .getByText("−Rs 525.25", { exact: true })
    .first()
    .waitFor({ timeout: 3500 });
  console.log("Quick open with 5s API delay:", Date.now() - start, "ms");
  await p.locator("header").getByText("Synced").waitFor();
  slow = false;
  await p.context().setOffline(true);
  await p.reload();
  await p.getByText("−Rs 525.25", { exact: true }).first().waitFor();
  await p.context().setOffline(false);
  await p.locator("header").getByText("Synced").waitFor();
  const q = await profile();
  await enter(q, "second@example.test", true);
  assert.equal(await q.locator("h2").innerText(), "Rs 0");
  const second = (await api(q, { action: "session" })).user.id;
  assert.equal((await api(q, read)).code, 403);
  assert.equal(
    (
      await api(q, {
        ...read,
        action: "write",
        book: JSON.parse(first.data),
        mutation: randomUUID(),
      })
    ).code,
    403,
  );
  const backup = (await api(p, read)).history[0];
  assert.equal(
    (await api(q, { action: "backup", expected: second, id: backup.id })).code,
    404,
  );
  assert.equal((await api(q, { ...read, expected: second })).version, 0);
  await expense(q, "90");
  await q.locator("header").getByText("Synced").waitFor();
  assert.equal(JSON.parse((await api(p, read)).data).entries.length, 2);
  await settings(q);
  await q.getByLabel("Quick open on this device").click();
  await q.locator("input[type=checkbox]:checked:enabled").first().waitFor();
  await click(q, "Sign out");
  await q.getByLabel("Email").waitFor();
  await q.reload();
  await q.getByLabel("Email").waitFor();
  assert.equal((await api(q, read)).code, 401);
  await enter(q, email, false, false, false);
  assert.equal(await q.locator("h2").innerText(), "−Rs 525");
  console.log(
    "Distinct tenants, scoped reads/writes/backups, logout and switching passed",
  );
  await q.context().setOffline(true);
  await q.reload();
  await q.getByLabel("Email").fill(email);
  await q.getByLabel("Password", { exact: true }).fill(password);
  await click(q, "Unlock offline");
  await q.getByText("Available balance").waitFor();
  await expense(q, "400");
  await expense(p, "260");
  await p.locator("header").getByText("Synced").waitFor();
  const remote = await api(p, read);
  assert.equal(JSON.parse(remote.data).entries.length, 3);
  assert.equal(
    (
      await api(p, {
        action: "write",
        expected: owner,
        version: 1,
        mutation: randomUUID(),
        book: JSON.parse(first.data),
      })
    ).code,
    409,
  );
  await q.context().setOffline(false);
  await q.locator("header").getByText("Conflict").waitFor();
  await settings(q);
  await click(q, "Use cloud copy");
  await click(q, "Close");
  await q.getByText("−Rs 785", { exact: true }).first().waitFor();
  assert.equal((await api(p, read)).data, remote.data);
  console.log(
    "Offline encrypted unlock, concurrent update conflict and explicit cloud resolution passed",
  );
  // Install a second shell while a draft is open, then apply it with an
  // offline, unsynced transaction and verify the eventual server record.
  await click(p, "Add transaction");
  await p.getByLabel("Amount (PKR)").fill("17.80");
  upgrade = true;
  await p.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    await reg.update();
    const worker = reg.installing || reg.waiting;
    if (!worker) throw Error("Missing update worker");
    if (worker.state === "installing") {
      await new Promise((resolve) =>
        worker.addEventListener("statechange", resolve, { once: true }),
      );
    }
    if (worker.state !== "installed" || reg.waiting !== worker)
      throw Error("Update did not finish installing");
  });
  assert.equal(await p.getByLabel("Amount (PKR)").inputValue(), "17.80");
  await p.context().setOffline(true);
  await click(p, "Save transaction");
  await p.locator("dialog").waitFor({ state: "hidden" });
  await p.getByText("App update ready", { exact: true }).waitFor();
  await click(p, "Later");
  await click(p, "Settings");
  await p.evaluate(() => localStorage.setItem("ledgers-last-release", "1.0.0"));
  await Promise.all([p.waitForEvent("load"), click(p, "Update now")]);
  await click(p, "Got it");
  await p.getByText("−Rs 803.05", { exact: true }).first().waitFor();
  await p.context().setOffline(false);
  await p.locator("header").getByText("Synced").waitFor();
  const synced = JSON.parse((await api(p, read)).data);
  assert.equal(synced.entries.filter((e) => e.cash === -1780).length, 1);
  console.log(
    "Offline PWA update, draft, Quick open and subsequent sync passed",
  );
  const before = await api(p, read);
  const original = (await api(p, { action: "session" })).user;
  await settings(p);
  await p.getByText("Password recovery", { exact: true }).click();
  const field = p.getByLabel("Current password", { exact: true });
  await field.fill(password);
  await click(p, "Show password");
  assert.equal(await field.getAttribute("type"), "text");
  await click(p, "Hide password");
  assert.equal(await field.getAttribute("type"), "password");
  await click(p, "Generate recovery code");
  const recovery = await p.locator(".recoveryCode").innerText();
  const reset = {
    action: "resetPassword",
    email,
    password: randomUUID(),
    recovery,
  };
  const fresh = await profile();
  assert.equal(
    (await api(fresh, { ...reset, recovery: "0".repeat(32) })).code,
    400,
  );
  await click(fresh, "Settings");
  await click(fresh, "Sign in or create account");
  await click(fresh, "Forgot password?");
  await fresh.getByLabel("Email", { exact: true }).fill(email);
  await fresh.getByLabel("Recovery code", { exact: true }).fill(recovery);
  await fresh.getByLabel("New password", { exact: true }).fill(reset.password);
  await click(fresh, "Reset password");
  await fresh.getByText(/Password updated/).waitFor();
  assert.equal((await api(p, read)).code, 401);
  assert.equal((await api(fresh, reset)).code, 400);
  assert.equal(
    (await api(fresh, { action: "login", email, password })).code,
    401,
  );
  const after = (
    await api(fresh, { action: "login", email, password: reset.password })
  ).user;
  assert.equal(after.id, original.id);
  assert.equal(after.key, original.key);
  assert.deepEqual(await api(fresh, read), before);
  console.log(
    "Password visibility, reset, session revocation, single use, owner, key and ledger preservation passed",
  );
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server?.closeAllConnections();
  server?.close();
  await app.close();
  await db.stop();
}
process.exit(0);
