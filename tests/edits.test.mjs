import test from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  convert,
  correctImport,
  signedImport,
  normalizeImports,
  entry,
} from "../app/ledger.ts";
import { trend } from "../app/trends.ts";
import { report } from "../app/report.ts";
import { validate } from "../app/backup.ts";
const fields = [
  "Dec 01, 2026 12:00 AM",
  "(-) Expense",
  "12.79",
  "Social",
  "Debt E",
  "Tea break",
];
const edit = {
  amount: "44.51",
  income: false,
  archive: false,
  category: "Food",
  title: "Lunch",
  date: "2026-12-02T13:00",
  account: "Card",
  historyAccount: "Debt E",
};
test("corrections preserve original row and respect historical cash mode", () => {
  const archived = convert(fields, true, "Card");
  assert.equal(archived.category, "Tea");
  const changed = correctImport(archived, edit);
  assert.equal(changed.id, archived.id);
  assert.equal(changed.cash, -4451);
  assert.equal(changed.spend, 4451);
  assert.equal(signedImport(changed), -4451);
  assert.deepEqual(changed.source, fields);
  assert.equal(correctImport(convert(fields, true), edit).cash, 0);
  const repayment = correctImport(archived, {
    ...edit,
    archive: true,
    income: true,
  });
  assert.equal(repayment.cash, 4451);
  assert.equal(repayment.income, 0);
  validate({ ...initial, entries: [repayment] });
  const correction = correctImport(changed, {
    ...edit,
    category: "Balance Adjustment",
  });
  assert.equal(
    report([correction], "My spending", "", "9999").adjustments,
    -4451,
  );
});
test("older imports map to Tea without affecting manual Social", () => {
  const imported = { ...convert(fields, false), category: "Social" };
  const manual = { ...entry("Expense", "Birthday"), category: "Social" };
  const b = normalizeImports({ ...initial, entries: [imported, manual] });
  assert.deepEqual(
    b.entries.map((e) => e.category),
    ["Tea", "Social"],
  );
  assert.equal(normalizeImports(b), b);
});
test("daily and monthly totals include project income, exclude archive and compare preceding days", () => {
  const items = [
    convert(fields, false, "Card"),
    convert(fields, true, "Card"),
    { ...convert(fields, false), date: "2026-11-30T12:00" },
    convert(
      [fields[0], "(+) Income", "75000", "Project Income", "Card", ""],
      false,
      "Card",
    ),
  ];
  const month = trend(
    items,
    "My spending",
    "Month",
    "2026-12",
    "",
    "",
    "2026-12-02",
  );
  assert.equal(month.average, 639.5);
  assert.equal(month.previous, 1279);
  assert.equal(month.income, 7500000);
  assert.equal(month.buckets.length, 31);
  const year = trend(
    items,
    "My spending",
    "Year",
    "2026-12",
    "",
    "",
    "2026-12-02",
  );
  assert.equal(year.buckets.length, 12);
  assert.equal(year.buckets[10].amount, 1279);
  assert.equal(year.total, 2558);
});
