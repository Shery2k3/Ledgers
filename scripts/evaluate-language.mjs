import { readFileSync } from "node:fs";
import { initial, entry, parse } from "../app/ledger.ts";
import { interpret } from "../app/quick/interpret.ts";
const file = process.argv.includes("--blind") ? "blind" : "dev";
const rows = readFileSync("Ledgers_PKR/" + file + ".jsonl", "utf8")
  .trim()
  .split(/\r?\n/)
  .map(JSON.parse);
const accounts = [
  "Card",
  "Cash",
  "HBL",
  "Meezan",
  "SadaPay",
  "JazzCash",
  "Easypaisa",
];
const b = {
  ...initial,
  accounts: Object.fromEntries(accounts.map((s) => [s, 0])),
  people: Object.fromEntries(
    "Arsal Arsalan Ali Alina Ayesha Ahmed Sara Hassan Bilal Hamza Noor Zain"
      .split(" ")
      .map((s) => [s, true]),
  ),
  entries: [
    { ...entry("Lent", "Lunch"), debts: { Arsal: 200000 } },
    { ...entry("Borrowed", "Dinner"), debts: { Sara: -300000 } },
  ],
};
const counts = {},
  samples = new Map();
const record = (r, key, example = "") => {
  counts[key] = (counts[key] || 0) + 1;
  if (example) samples.set(key + " " + r.family, r.text + " -> " + example);
};
const times = [];
for (const r of rows) {
  const start = performance.now();
  const d = interpret(
    r.text,
    b,
    accounts,
    b.categories,
    [],
    "2026-12-23T14:00",
  );
  times.push(performance.now() - start);
  record(r, r.status);
  if (r.status !== "draft") {
    if (d.overpayment && r.ask.includes("settlement"))
      record(r, "overpayment review");
    else if (!d.error) record(r, r.status + " offered", d.intent);
    continue;
  }
  if (d.error) {
    record(r, "missed", d.error);
    continue;
  }
  if (d.intent !== r.intent) {
    record(r, "wrong intent", r.intent + " vs " + d.intent);
    continue;
  }
  if (parse(d.amount) !== r.amountPaisa) {
    record(r, "wrong amount", d.amount);
    continue;
  }
  record(r, "intent+amount");
  const errors = [];
  if ((r.account && d.account !== r.account) || (r.to && r.to !== d.to))
    errors.push("account");
  if (r.category && r.category !== d.category) errors.push("category");
  if ((r.date || "2026-12-23") !== d.date.slice(0, 10)) errors.push("date");
  if (
    r.people
      .filter((x) => x !== "Me")
      .sort()
      .join() !== d.people.sort().join()
  )
    errors.push("people");
  if (r.split && d.each !== (r.split === "per_person")) errors.push("split");
  if (!errors.length) record(r, "matched");
  else record(r, errors.join(","), d.category);
}
console.log(
  file,
  counts,
  "p95 ms",
  times.sort((a, b) => a - b)[Math.floor(0.95 * times.length)],
);
if (process.argv.includes("--detail"))
  for (const [k, v] of samples) console.log(k, v);
if (
  [
    "wrong amount",
    "wrong intent",
    "ignore offered",
    "unsupported offered",
    "clarify offered",
  ].some((k) => counts[k]) ||
  counts.matched < (file === "dev" ? 710 : 150)
)
  process.exitCode = 1;
