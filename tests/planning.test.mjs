import test from "node:test";
import assert from "node:assert/strict";
import { outlook, savings, recurring } from "../app/planning.ts";

const row = (date, spend = 10000, extra = {}) => ({
  date: date + "T12:00",
  spend,
  income: 0,
  title: "Internet",
  kind: "Expense",
  category: "Bills",
  ...extra,
});
test("projection uses elapsed calendar days and personal shares only", () => {
  const entries = [
    row("2024-02-01", 10000, { cash: -20000, kind: "Shared" }),
    row("2024-02-05", 5000, { archive: true }),
    row("2024-02-12"),
    row("2024-01-30"),
    row("2024-02-02", 0, { kind: "Transfer", cash: -5000 }),
  ];
  const result = outlook(entries, "2024-02-10");
  assert.equal(result.projection, 29000);
  assert.equal(result.categories.get("Bills"), 10000);
  assert.equal(outlook(entries, "2024-02-29").projection, 20000);
});
test("YTD includes project income, matches prior dates and distinguishes zero income", () => {
  const data = savings(
    [
      row("2024-02-28", 0, { category: "Project Income", income: 20000 }),
      row("2024-02-29"),
      row("2024-01-10", 500),
      row("2023-02-28", 5000),
      row("2023-03-01"),
      row("2024-03-01"),
    ],
    2024,
    "2024-02-29",
  );
  assert.equal(data.current.months[1].rate, 0.5);
  assert.equal(data.current.months[0].rate, null);
  assert.equal(data.current.saved, 9500);
  assert.equal(data.previous.cutoff, "2023-02-28");
  assert.equal(data.previous.spent, 5000);
});
test("recurring expenses need three comparable named charges and track month ends", () => {
  const items = ["2026-01-31", "2026-02-28", "2026-03-31"].map((d) => row(d));
  assert.deepEqual(recurring(items.slice(0, 2), "2026-04-01"), []);
  for (const change of [
    { archive: true },
    { title: "Bills" },
    { spend: 30000 },
    { category: "Food" },
  ]) {
    assert.equal(
      recurring([{ ...items[0], ...change }, ...items.slice(1)], "2026-04-01")
        .length,
      0,
    );
  }
  const [plan] = recurring(items, "2026-04-01");
  assert.equal(plan.interval, "Monthly");
  assert.equal(plan.due, "2026-04-30");
  assert.equal(recurring(items, "2026-05-01")[0].overdue, true);
  const weekly = ["2026-03-01", "2026-03-08", "2026-03-15"].map((d) =>
    row(d, 300),
  );
  assert.equal(recurring(weekly, "2026-03-16")[0].monthly, 1300);
  const yearly = ["2024-03-01", "2025-03-01", "2026-03-01"].map((d) =>
    row(d, 1200),
  );
  assert.equal(recurring(yearly, "2026-03-16")[0].monthly, 100);
});
