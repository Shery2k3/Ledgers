import test from "node:test";
import assert from "node:assert/strict";
import { initial, convert, balance, dues } from "../app/ledger.ts";
import { report } from "../app/report.ts";
import { validate } from "../app/backup.ts";

test("combined cash flow includes debt history and signed corrections once", () => {
  const row = (category, n, archive = false) =>
    convert(
      [
        "Jan 31, 2026 11:59 PM",
        n > 0 ? "(+) Income" : "(-) Expense",
        String(Math.abs(n)),
        category,
        archive ? "Debt Example" : "Card",
        "",
      ],
      archive,
      "Card",
    );
  const entries = [
    row("Opening Balance", 100),
    row("Balance Adjustment", -10.25),
    row("Balance Adjustment", 5),
    row("Project Income", 40),
    row("Salary", 50),
    row(" transportation ", -25),
    row("Food", -15, true),
    row("Refunds", 10, true),
  ];
  const book = {
    ...initial,
    entries,
    categories: [...new Set(entries.map((e) => e.category))],
  };
  validate(book);
  assert.equal(balance(book, "Card"), 15475);
  assert.deepEqual(dues(book, "Example"), []);
  const spending = report(entries, "My spending", "", "9999");
  assert.equal(spending.total, 2500);
  assert.equal(spending.groups[0].category, "Fuel");
  assert.equal(spending.adjustments, -525);
  assert.equal(spending.inflows - spending.outflows, 15475);
  const income = report(entries, "Income", "", "9999");
  assert.equal(income.total, 5000);
  assert.equal(income.projectIncome, 4000);
  assert.deepEqual(
    income.groups.map((g) => g.category),
    ["Salary"],
  );
});
