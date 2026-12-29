import Papa from "papaparse";
export type Entry = {
  id: string;
  date: string;
  title: string;
  category: string;
  account: string;
  cash: number;
  spend: number;
  income: number;
  debts: Record<string, number>;
  payments?: Record<string, number>;
  // Signed part of a repayment still owed in the opposite direction.
  overpayment?: number;
  to?: string;
  source?: string[];
  correctedAmount?: number;
  historyAccount?: string;
  archive?: boolean;
  kind: string;
};
export type Book = {
  styles?: Record<string, { icon: string; color: string }>;
  revision: number;
  accounts: Record<string, number>;
  categories: string[];
  people: Record<string, boolean>;
  entries: Entry[];
  imported?: boolean;
};
export const initial: Book = {
  revision: 0,
  accounts: { Cash: 0, Card: 0 },
  categories: [
    "Food",
    "Fuel",
    "Bills",
    "Payments",
    "Transportation",
    "Shopping",
    "Social",
    "Tea",
    "Health",
    "Salary",
    "Other",
  ],
  people: {},
  entries: [],
};
export const unique = (items: string[]) => Array.from(new Set(items));
export const sum = (a: number[]) => a.reduce((n, x) => n + x, 0);
const whole = new Intl.NumberFormat("en-US");
export function formatMoney(paisa: number, precise = false) {
  // Averages can contain fractions of a paisa. Round once at display precision.
  const amount = precise ? Math.round(Math.abs(paisa)) : Math.abs(paisa);
  const rupees = precise ? Math.floor(amount / 100) : Math.round(amount / 100);
  const fraction = precise ? "." + String(amount % 100).padStart(2, "0") : "";
  const sign = paisa < 0 && (precise ? amount : rupees) ? "\u2212" : "";
  return sign + "Rs " + whole.format(rupees) + fraction;
}
export function parse(s: string, signed = false) {
  if (!/^-?\d{1,11}(\.\d{1,2})?$/.test(s.trim()))
    throw Error("Enter an amount with up to two decimal places.");
  const n = Math.round(Number(s) * 100);
  if (!signed && n <= 0) throw Error("Enter an amount greater than zero.");
  return n;
}
export function name(s: string) {
  s = s.trim();
  if (!s || s in Object.prototype || s.toLowerCase() === "me")
    throw Error("Choose a valid name other than Me.");
  return s;
}
export function split(
  total: number,
  who: string[],
  mode: string,
  custom: Record<string, string>,
) {
  if (!who.length) throw Error("Select at least one participant.");
  return Object.fromEntries(
    who.map((p, i) => [
      p,
      mode === "Custom"
        ? parse(custom[p] || "")
        : mode === "Equal"
          ? Math.floor(total / who.length) + Number(i < total % who.length)
          : total,
    ]),
  ) as Record<string, number>;
}
export function stamp() {
  const d = new Date();
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
export function entry(kind: string, title: string, date = stamp()): Entry {
  return {
    id: crypto.randomUUID(),
    date,
    kind,
    title: title || kind,
    category: "",
    account: "",
    cash: 0,
    spend: 0,
    income: 0,
    debts: {},
  };
}
export function bill(e: Entry, shares: Record<string, number>, payer: string) {
  const { Me = 0, ...others } = shares;
  if (payer !== "Me" && Object.keys(others).length)
    throw Error("When a friend pays, enter just your own share.");
  if (Object.values(shares).some((x) => x <= 0))
    throw Error("Every share must be positive.");
  return {
    ...e,
    account: payer === "Me" ? e.account : "",
    cash: payer === "Me" ? -sum(Object.values(shares)) : 0,
    spend: Me,
    debts: payer === "Me" ? others : { [payer]: -Me },
  };
}
// A transfer's cash is the full source debit. Only its fee is spending.
export function transferred(e: Entry) {
  return -e.cash - e.spend;
}
export function transfer(
  e: Entry,
  to: string,
  principal: number,
  fee: string,
  categories: string[],
) {
  if (!e.account || !to || e.account === to)
    throw Error("Select different accounts.");
  const spend = fee.trim() ? parse(fee, true) : 0;
  if (spend < 0) throw Error("Enter a positive fee or leave it blank.");
  const category = spend
    ? e.category ||
      categories.find((c) => c === "Payments") ||
      categories.find((c) => c === "Other") ||
      categories[0]
    : "";
  return { ...e, to, cash: -principal - spend, spend, category };
}
export function repeatable(e: Entry) {
  return (
    ["Expense", "Income", "Transfer"].includes(e.kind) &&
    !e.source &&
    !e.archive &&
    !e.payments &&
    !e.overpayment &&
    !Object.keys(e.debts).length &&
    !isReconciliation(e.category) &&
    !!e.cash
  );
}
export function defaultAccount(
  b: Book,
  accounts: string[],
  kind: string,
  useLast: boolean,
) {
  if (useLast && (kind === "Income" || kind === "Expense")) {
    for (let i = b.entries.length - 1; i >= 0; i--) {
      const e = b.entries[i];
      if (e.kind === kind && repeatable(e) && accounts.includes(e.account))
        return e.account;
    }
  }
  return accounts[0];
}
export function withdrawal(accounts: string[]) {
  const to = accounts.find((a) => a.toLowerCase() === "cash") || "";
  const sources = accounts.filter((a) => a !== to);
  return {
    to,
    account: accounts[0] !== to || sources.length === 1 ? sources[0] || "" : "",
  };
}
export function balance(b: Book, a: string) {
  return (
    b.accounts[a] +
    sum(
      b.entries.map((e) =>
        e.account === a ? e.cash : e.to === a ? transferred(e) : 0,
      ),
    )
  );
}
export function originalDue(e: Entry, person: string) {
  if (!Object.hasOwn(e.debts, person)) return 0;
  return e.payments ? (e.overpayment ?? 0) : e.debts[person];
}
export function checkAllocations(b: Book, next: Entry) {
  const applied = new Map<string, number>();
  for (const payment of b.entries) {
    const amount = payment.payments?.[next.id];
    if (!amount) continue;
    const person = Object.keys(payment.debts)[0];
    applied.set(person, (applied.get(person) || 0) + amount);
  }
  for (const [person, paid] of applied) {
    const share = originalDue(next, person);
    if (share * paid <= 0 || Math.abs(share) < Math.abs(paid))
      throw Error(
        "Keep " +
          person +
          "’s share at least as large as their recorded payments, or edit those payments first.",
      );
  }
}
export function dues(b: Book, p: string) {
  const paid = new Map<string, number>();
  for (const e of b.entries)
    if (Object.hasOwn(e.debts, p) && e.payments)
      for (const [id, n] of Object.entries(e.payments))
        paid.set(id, (paid.get(id) || 0) + n);
  return b.entries
    .filter((e) => originalDue(e, p))
    .map((e) => ({ e, left: originalDue(e, p) - (paid.get(e.id) || 0) }))
    .filter((d) => d.left)
    .sort((a, b) => a.e.date.localeCompare(b.e.date));
}
export function settlementSummary(b: Book, p: string) {
  const open = dues(b, p);
  const receive = sum(open.map(({ left }) => Math.max(0, left)));
  const owe = sum(open.map(({ left }) => Math.max(0, -left)));
  return {
    open,
    receive,
    owe,
    net: receive - owe,
    offset: Math.min(receive, owe),
  };
}

export function position(b: Book) {
  const cash = sum(Object.keys(b.accounts).map((a) => balance(b, a)));
  let owed = 0,
    owe = 0;
  for (const p of Object.keys(b.people)) {
    const { receive, owe: payable } = settlementSummary(b, p);
    owed += receive;
    owe += payable;
  }
  return { cash, owed, owe, net: cash + owed - owe };
}

// Both sides of an offset are equal. Count only one side of the cancellation.
export function offsetAmount(e: Entry) {
  return sum(Object.values(e.payments ?? {}).filter((n) => n > 0));
}

export function activityAmount(e: Entry) {
  if (e.kind === "Offset") return offsetAmount(e);
  if (e.source) return signedImport(e);
  return e.cash || -e.spend || sum(Object.values(e.debts));
}

export function settleAll(
  b: Book,
  p: string,
  account: string,
  date: string,
): Book {
  const { open, net, offset } = settlementSummary(b, p);
  if (!open.length) throw Error("No outstanding items.");
  if (net && !Object.hasOwn(b.accounts, account))
    throw Error("Choose an account.");
  const ids = open.map(({ e }) => e.id);
  const next = { ...b, entries: [...b.entries] };
  // Allocate the repayment against the remainder after cancelling mutual debts.
  if (offset)
    next.entries.push({ ...settle(next, p, offset, "", ids, true), date });
  if (net) next.entries.push({ ...settle(next, p, net, account, ids), date });
  return next;
}

export function settle(
  b: Book,
  p: string,
  amount: number,
  account: string,
  ids: string[],
  offset = false,
) {
  const e = entry(
    offset ? "Offset" : "Repayment",
    offset
      ? "Offset with " + p
      : amount > 0
        ? p + " paid you"
        : "You paid " + p,
  );
  const payments: Record<string, number> = {};
  const selected = new Set(ids);
  const open = dues(b, p);
  for (const target of offset ? [amount, -amount] : [amount]) {
    let remaining = target;
    for (const { e: debt, left } of open) {
      if (!remaining || left * target <= 0 || !selected.has(debt.id)) continue;
      const n =
        Math.sign(target) * Math.min(Math.abs(remaining), Math.abs(left));
      payments[debt.id] = n;
      remaining -= n;
    }
    if (remaining) {
      if (offset) throw Error("Offset exceeds selected balance.");
      if (remaining === target) throw Error("Select a debt to settle.");
      e.overpayment = -remaining;
    }
  }
  return {
    ...e,
    account: offset ? "" : account,
    cash: offset ? 0 : amount,
    debts: { [p]: offset ? 0 : -amount },
    payments,
  };
}
export type Row = {
  fields: string[];
  skip: boolean;
  confirmed: boolean;
  issue: string;
};
export function readCSV(text: string) {
  const result = Papa.parse<string[]>(text.replace(/^\uFEFF/, "").trim(), {
    skipEmptyLines: "greedy",
    delimiter: ",",
  });
  if (result.errors.length)
    throw Error("Check CSV formatting. " + result.errors[0].message);
  if (
    result.data
      .shift()
      ?.map((x) => x.trim())
      .join() !== "TIME,TYPE,AMOUNT,CATEGORY,ACCOUNT,NOTES" ||
    !result.data.length
  )
    throw Error(
      "Choose a MyMoney CSV with TIME, TYPE, AMOUNT, CATEGORY, ACCOUNT and NOTES.",
    );
  const seen = new Set<string>();
  return result.data.map((fields) => {
    const key = JSON.stringify(fields);
    const issue =
      fields.length !== 6
        ? "Unexpected column count"
        : seen.has(key)
          ? "Possible duplicate"
          : "";
    seen.add(key);
    return { fields, issue, skip: false, confirmed: false };
  });
}
function csvDate(s: string) {
  const m = /^([A-Za-z]{3}) (\d{1,2}), (\d{4}) (\d{1,2}):(\d\d) (AM|PM)$/.exec(
    s,
  );
  if (!m || +m[4] < 1 || +m[4] > 12) throw Error("Check date and time");
  const [, mon, day, year, h, min, ap] = m;
  const month = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec"
    .split(" ")
    .indexOf(mon);
  const date = new Date(
    Date.UTC(+year, month, +day, (+h % 12) + (ap === "PM" ? 12 : 0), +min),
  );
  if (
    month < 0 ||
    date.getUTCMonth() !== month ||
    date.getUTCDate() !== +day ||
    +min > 59
  )
    throw Error("Invalid date");
  return date.toISOString().slice(0, 16);
}
const aliases = new Map([
  ["transportation", "Fuel"],
  ["social", "Tea"],
  ["opening balance", "Opening Balance"],
  ["balance adjustment", "Balance Adjustment"],
  ["project income", "Project Income"],
]);
export function importCategory(raw: string) {
  return aliases.get(raw.trim().toLowerCase()) ?? raw.trim();
}
export function isReconciliation(category: string) {
  return category === "Opening Balance" || category === "Balance Adjustment";
}
export function normalizeImports(book: Book): Book {
  let changed = false;
  const entries = book.entries.map((e) => {
    if (
      !e.source ||
      e.correctedAmount !== undefined ||
      e.category.toLowerCase() !== "social" ||
      e.source[3].trim().toLowerCase() !== "social"
    )
      return e;
    changed = true;
    return {
      ...e,
      category: "Tea",
      title: e.title === "Social" ? "Tea" : e.title,
    };
  });
  return changed
    ? { ...book, categories: unique([...book.categories, "Tea"]), entries }
    : book;
}
export function signedImport(e: Entry) {
  if (!e.source) throw Error("Select an imported entry.");
  return (
    e.correctedAmount ??
    (e.source[1].includes("+") ? 1 : -1) * parse(e.source[2])
  );
}
export function correctImport(
  old: Entry,
  values: {
    amount: string;
    income: boolean;
    archive: boolean;
    account: string;
    historyAccount: string;
    date: string;
    title: string;
    category: string;
  },
): Entry {
  if (!old.source) throw Error("Select an imported entry.");
  const { income, archive, category, date } = values;
  const amount = parse(values.amount);
  const correctedAmount = income ? amount : -amount;
  const adjustment = isReconciliation(category);
  const personal = !archive && !adjustment;
  return {
    ...old,
    archive,
    category,
    correctedAmount,
    date,
    title: values.title.trim() || category,
    historyAccount: name(values.historyAccount),
    account: values.account,
    kind: adjustment
      ? category
      : archive
        ? income
          ? "Past repayment"
          : "Past advance"
        : income
          ? "Income"
          : "Expense",
    cash: old.cash === 0 ? 0 : correctedAmount,
    spend: personal && !income ? amount : 0,
    income: personal && income ? amount : 0,
  };
}
// A destination means all source accounts represent movements of one bank balance.
// Archive determines personal reporting independently of the bank movement.
export function convert(fields: string[], archive: boolean, destination = "") {
  const [time, type, amount, rawCategory, account, notes] = fields.map((x) =>
    x.trim(),
  );
  const category = importCategory(rawCategory);
  const n = parse(amount),
    income = type === "(+) Income";
  if (!income && type !== "(-) Expense") throw Error("Unknown type");
  name(account);
  if (!category) throw Error("Missing category");
  const adjustment = isReconciliation(category);
  const personal = !archive && !adjustment;
  return {
    ...entry(
      adjustment
        ? category
        : archive
          ? income
            ? "Past repayment"
            : "Past advance"
          : income
            ? "Income"
            : "Expense",
      notes || category,
      csvDate(time),
    ),
    category,
    source: fields,
    archive,
    account: destination || (archive ? "" : account),
    cash: destination ? (income ? n : -n) : 0,
    spend: personal && !income ? n : 0,
    income: personal && income ? n : 0,
  };
}
