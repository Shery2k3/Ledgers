import { originalDue, type Book, type Entry } from "./ledger.ts";

const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const safeName = (v: string) =>
  typeof v === "string" && v.trim() !== "" && !(v in Object.prototype);
const numbers = (v: unknown) =>
  record(v) &&
  Object.keys(v).every(safeName) &&
  Object.values(v).every(Number.isSafeInteger);
function check(valid: unknown): asserts valid {
  if (!valid)
    throw Error(
      "Invalid or incompatible Ledgers backup. The ledger has not changed.",
    );
}
export function validate(value: unknown): Book {
  check(record(value));
  const b = value as Book;
  check(
    Number.isSafeInteger(b.revision) &&
      b.revision >= 0 &&
      numbers(b.accounts) &&
      Object.keys(b.accounts).length,
  );
  check(
    Array.isArray(b.categories) &&
      b.categories.length &&
      b.categories.every(safeName) &&
      new Set(b.categories).size === b.categories.length,
  );
  check(
    record(b.people) &&
      Object.keys(b.people).every(safeName) &&
      Object.values(b.people).every((v) => typeof v === "boolean"),
  );
  check(b.imported === undefined || typeof b.imported === "boolean");
  if (b.styles !== undefined)
    check(
      record(b.styles) &&
        Object.values(b.styles).every(
          (s) =>
            s && typeof s.icon === "string" && /^#[a-f\d]{6}$/i.test(s.color),
        ),
    );
  check(Array.isArray(b.entries));
  const ids = new Map<string, Entry>();
  for (const e of b.entries) {
    if (e?.correctedAmount !== undefined)
      check(
        !!e.source &&
          Number.isSafeInteger(e.correctedAmount) &&
          e.correctedAmount !== 0,
      );
    if (e?.historyAccount !== undefined) check(safeName(e.historyAccount));
    check(
      e &&
        safeName(e.id) &&
        !ids.has(e.id) &&
        [e.title, e.category, e.kind, e.date, e.account].every(
          (s) => typeof s === "string",
        ),
    );
    check(
      /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(e.date) &&
        Number.isFinite(Date.parse(e.date)),
    );
    check(
      (!e.account || Object.hasOwn(b.accounts, e.account)) &&
        (e.to === undefined || Object.hasOwn(b.accounts, e.to)),
    );
    check(
      (!e.category || b.categories.includes(e.category)) &&
        [e.cash, e.spend, e.income].every(Number.isSafeInteger) &&
        e.spend >= 0 &&
        e.income >= 0,
    );
    check(
      numbers(e.debts) &&
        Object.keys(e.debts).every((p) => Object.hasOwn(b.people, p)),
    );
    check(e.archive === undefined || typeof e.archive === "boolean");
    if (e.kind === "Transfer" && e.spend) {
      check(
        e.account &&
          e.to &&
          e.to !== e.account &&
          -e.cash > e.spend &&
          !e.income,
      );
    }
    if (e.source !== undefined)
      check(
        Array.isArray(e.source) &&
          e.source.length === 6 &&
          e.source.every((s) => typeof s === "string") &&
          Number.isFinite(Number(e.source[2])),
      );
    ids.set(e.id, e);
    if (e.overpayment !== undefined)
      check(
        e.payments &&
          e.kind === "Repayment" &&
          e.account &&
          Number.isSafeInteger(e.overpayment) &&
          e.overpayment * e.cash < 0 &&
          Math.abs(e.overpayment) < Math.abs(e.cash),
      );
  }
  const paid = new Map<string, number>();
  const earlier = new Set<string>();
  for (const e of b.entries) {
    if (e.payments !== undefined) {
      check(numbers(e.payments) && Object.keys(e.debts).length === 1);
      const [person] = Object.keys(e.debts);
      let total = 0;
      for (const [target, n] of Object.entries(e.payments)) {
        const debt = ids.get(target);
        check(debt && (!debt.payments || earlier.has(target)));
        const due = originalDue(debt, person);
        check(due * n > 0 && (!e.cash || e.cash * n > 0));
        const key = JSON.stringify([person, target]);
        const amount = (paid.get(key) || 0) + n;
        check(Math.abs(amount) <= Math.abs(due));
        paid.set(key, amount);
        total += n;
      }
      check(
        total === e.cash + (e.overpayment ?? 0) && e.cash === -e.debts[person],
      );
    }
    earlier.add(e.id);
  }
  return b;
}
const encode = (bytes: Uint8Array) =>
  btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export async function passwordKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
) {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function pack(book: Book, password: string) {
  const plain = JSON.stringify(validate(book));
  if (!password) return plain;
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await passwordKey(password, salt),
    new TextEncoder().encode(plain),
  );
  return JSON.stringify({
    format: "ledgers-v1",
    salt: encode(salt),
    iv: encode(iv),
    data: encode(new Uint8Array(encrypted)),
  });
}
export async function unpack(text: string, password: string) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw Error("Choose a Ledgers JSON backup.");
  }
  if (data?.format === "ledgers-v1") {
    try {
      const plain = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: decode(data.iv) },
        await passwordKey(password, decode(data.salt)),
        decode(data.data),
      );
      data = JSON.parse(new TextDecoder().decode(plain));
    } catch {
      throw Error("Incorrect password or damaged backup.");
    }
  }
  return validate(data);
}
