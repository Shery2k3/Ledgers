import Dexie from "dexie";
import { initial, normalizeImports, stamp, type Book } from "./ledger";
import { validate, passwordKey } from "./backup";
import type { Snapshot } from "./device";

export type User = {
  id: string;
  email: string;
  key: string | CryptoKey;
  expires?: number;
};
type State = {
  book: Book;
  history: Snapshot[];
  version: number;
  dirty: boolean;
  mutation: string;
  preserve: boolean;
};
type Box = { iv: Uint8Array<ArrayBuffer>; bytes: ArrayBuffer };
type Offline = {
  id: string;
  email: string;
  salt: Uint8Array<ArrayBuffer>;
  wrapped: Box;
  quick?: { key: CryptoKey; expires: number };
};
type Answer = {
  hint?: unknown;
  recovery?: string;
  user?: User | null;
  version: number;
  data?: string;
  mutation?: string;
  history: { id: string; at: string }[];
  error?: string;
};
export class CloudError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function request(
  action: string,
  params: Record<string, unknown> = {},
): Promise<Answer> {
  const response = await fetch("/api/cloud", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-Ledgers": "1" },
    body: JSON.stringify({ action, ...params }),
    signal: AbortSignal.timeout(20000),
  });
  const result = await response.json();
  if (!response.ok)
    throw new CloudError(result.error || "Cloud unavailable.", response.status);
  return result;
}
const db = new Dexie("Ledgers");
db.version(1).stores({ books: "" });
const books = db.table<Book, string>("books");
const histories = db.table<Snapshot[], string>("books");
const vaults = db.table<Box, string>("books");
const offline = db.table<Offline, string>("books");
const text = new TextEncoder();
async function seal(key: CryptoKey, value: unknown) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return {
    iv,
    bytes: await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      text.encode(JSON.stringify(value)),
    ),
  };
}
async function unseal(key: CryptoKey, box: Box) {
  const bytes = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: box.iv },
    key,
    box.bytes,
  );
  return JSON.parse(new TextDecoder().decode(bytes));
}
export async function remember(user: User, password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const wrapped = await seal(await passwordKey(password, salt), user.key);
  await offline.put(
    { id: user.id, email: user.email, salt, wrapped },
    "offline",
  );
}
export const forget = () => offline.delete("offline");
export async function disableQuick(id?: string) {
  await db.transaction("rw", offline, async () => {
    const data = await offline.get("offline");
    if (data?.quick && (!id || data.id === id)) {
      delete data.quick;
      await offline.put(data, "offline");
    }
  });
}
export async function quickVault() {
  const data = await offline.get("offline");
  if (!data?.quick) return;
  const { key, expires } = data.quick;
  if (!(expires > Date.now()) || !(key instanceof CryptoKey)) {
    await disableQuick(data.id);
    return;
  }
  return new Vault({ id: data.id, email: data.email, key, expires });
}
export async function unlock(email: string, password: string): Promise<User> {
  const data = await offline.get("offline");
  if (data && email.trim().toLowerCase() === data.email) {
    try {
      return {
        email: data.email,
        id: data.id,
        key: await unseal(await passwordKey(password, data.salt), data.wrapped),
      };
    } catch {}
  }
  throw Error(
    "Cannot unlock this offline account. Check your credentials or reconnect.",
  );
}
function addCopy(state: State, label: string) {
  const date = stamp();
  if (
    label === "Daily" &&
    state.history.some(
      (x) => x.label === label && x.date.slice(0, 10) === date.slice(0, 10),
    )
  )
    return;
  state.history = [
    { date, label, book: state.book },
    ...state.history.slice(0, 9),
  ];
}
function empty(): State {
  return {
    book: initial,
    version: 0,
    mutation: "",
    dirty: false,
    preserve: false,
    history: [],
  };
}
export class Vault {
  private name: string;
  private key?: Promise<CryptoKey>;
  constructor(public user: User | null) {
    this.name = "account:" + user?.id;
    if (user)
      this.key =
        typeof user.key !== "string"
          ? Promise.resolve(user.key)
          : crypto.subtle.importKey(
              "raw",
              Uint8Array.from(user.key.match(/../g)!, (s) => parseInt(s, 16)),
              "AES-GCM",
              false,
              ["encrypt", "decrypt"],
            );
  }
  // Device preferences use the same per-user encryption, outside ledger state.
  async packPreferences<T>(value: T) {
    return this.key
      ? { encrypted: await seal(await this.key, value) }
      : { local: value };
  }
  async unpackPreferences<T>(row: { encrypted?: Box; local?: T }): Promise<T> {
    if (this.key && row.encrypted) return unseal(await this.key, row.encrypted);
    if (!this.key && row.local !== undefined) return row.local;
    throw Error("Preferences do not match this ledger.");
  }
  async enableQuick() {
    const user = this.user;
    if (!user?.expires || user.expires <= Date.now())
      throw Error("Sign in again to enable quick open.");
    const expires = user.expires;
    const key = await this.key!;
    await db.transaction("rw", offline, async () => {
      const data = await offline.get("offline");
      if (!data || data.id !== user.id)
        throw Error("Sign in again on this device.");
      await offline.put({ ...data, quick: { key, expires } }, "offline");
    });
  }
  async load(): Promise<State> {
    const state = empty();
    if (!this.user) {
      state.book = normalizeImports((await books.get("main")) || initial);
      state.history = (await histories.get("history")) || [];
      return state;
    }
    const box = await vaults.get(this.name);
    if (!box) return state;
    const saved: State = await unseal(await this.key!, box);
    saved.book = normalizeImports(validate(saved.book));
    return saved;
  }
  async open() {
    const state = await this.load();
    if (!this.user || state.version || state.dirty || !navigator.onLine)
      return state;
    const remote = await request("read", {
      expected: this.user.id,
      version: 0,
    });
    if (!remote.version) return state;
    return this.accept(remote, state);
  }
  private async change(fn: (state: State) => void) {
    return db.transaction("rw", books, async () => {
      const state = await Dexie.waitFor(this.load());
      fn(state);
      if (this.user) {
        const box = await Dexie.waitFor(this.key!.then((k) => seal(k, state)));
        await vaults.put(box, this.name);
      } else {
        await books.put(state.book, "main");
        await histories.put(state.history, "history");
      }
      return state;
    });
  }
  async link(revision: number) {
    if (!this.user) throw Error("Sign in first.");
    const remote = await request("read", {
      expected: this.user.id,
      version: 0,
    });
    if (remote.version !== 0)
      throw Error(
        "That account already has a cloud ledger. Your device copy was left separate. Sign in without linking.",
      );
    await db.transaction("rw", books, async () => {
      if (await vaults.get(this.name))
        throw Error(
          "This account already has a device ledger. Sign in without linking.",
        );
      const local = await new Vault(null).load();
      if (!local.book.revision || local.book.revision !== revision)
        throw Error("The device ledger changed. Reload before linking.");
      validate(local.book);
      if (text.encode(JSON.stringify(local.book)).length > 1800000)
        throw Error(
          "This ledger exceeds the 1.8 MB cloud limit. Your local ledger is unchanged.",
        );
      addCopy(local, "Before linking");
      local.dirty = true;
      local.mutation = crypto.randomUUID();
      const box = await Dexie.waitFor(this.key!.then((k) => seal(k, local)));
      const test: State = await Dexie.waitFor(
        this.key!.then((k) => unseal(k, box)),
      );
      if (JSON.stringify(test.book) !== JSON.stringify(local.book))
        throw Error("Could not verify the safety copy.");
      await vaults.put(box, this.name);
      // Invalidate open legacy tabs without erasing another account's cache.
      await books.put({ ...initial, revision: revision + 1 }, "main");
      await histories.delete("history");
    });
  }
  save(revision: number, book: Book, reset: boolean, replace: boolean) {
    return this.change((state) => {
      if (state.book.revision !== revision)
        throw Error("The ledger changed in another tab. Reload first.");
      if (reset) state.history = [];
      else if (replace) addCopy(state, "Before restore");
      else if (revision) addCopy(state, "Daily");
      state.book = book;
      state.dirty = true;
      state.preserve = state.preserve || reset || replace;
      state.mutation = crypto.randomUUID();
    });
  }
  async capture(revision: number) {
    await this.change((s) => {
      if (s.book.revision !== revision)
        throw Error("Reload before saving a copy.");
      addCopy(s, "Manual");
    });
  }
  async accept(remote: Answer, original: State, preferLocal = false) {
    return this.change((state) => {
      if (
        state.book.revision !== original.book.revision ||
        state.version !== original.version ||
        state.mutation !== original.mutation
      )
        throw Error("Changes pending. Sync again.");
      if (!preferLocal) {
        if (!remote.data) throw Error("No cloud copy found.");
        if (state.book.revision) addCopy(state, "Before sync");
        state.book = {
          ...normalizeImports(validate(JSON.parse(remote.data))),
          revision: state.book.revision + 1,
        };
      }
      state.version = remote.version;
      state.dirty = preferLocal;
      state.preserve = preferLocal;
      state.mutation = preferLocal
        ? crypto.randomUUID()
        : remote.mutation || "";
    });
  }
  async acknowledge(version: number, original: State) {
    return this.change((state) => {
      if (state.version !== original.version) return;
      state.version = version;
      if (state.mutation === original.mutation) {
        state.dirty = false;
        state.preserve = false;
      }
    });
  }
}
