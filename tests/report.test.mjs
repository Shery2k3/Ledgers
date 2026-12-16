import { test } from "node:test";
import assert from "node:assert/strict";
import { report } from "../app/report.ts";
const data = [
  { kind: "Shared", cash: -1500, spend: 500, category: "Food" },
  { kind: "Friend paid", cash: 0, spend: 750, category: "Food" },
  { kind: "Expense", source: ["csv"], cash: 0, spend: 250, category: "Fuel" },
  { kind: "Transfer", cash: -2500 },
  { kind: "Repayment", cash: 500 },
  { kind: "Income", income: 2300, category: "Salary" },
  { archive: true, income: 999, spend: 100 },
  {
    date: "2026-11-30",
    kind: "Expense",
    cash: -300,
    spend: 300,
    category: "Food",
  },
].map((e) => ({ date: "2026-12-01T23:59", ...e }));
test("personal, full purchase, and income totals respect dates and archives", () => {
  const totals = (mode) => report(data, mode, "2026-12-01", "2026-12-01");
  assert.deepEqual(
    totals("My spending").groups.map((g) => g.amount),
    [1250, 250],
  );
  assert.equal(totals("Total paid").total, 1750);
  assert.equal(totals("Income").total, 2300);
  assert.equal(totals("My spending").count, 3);
});
