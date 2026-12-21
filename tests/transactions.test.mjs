import test from "node:test";
import assert from "node:assert/strict";
import { entry, bill } from "../app/ledger.ts";
import { transactions, transactionsCsv } from "../app/transactions.ts";
import { transactionsPdf } from "../app/statementPdf.ts";
import { PDFDocument } from "pdf-lib";

const options = {
  from: "2026-12-01",
  to: "2026-12-31",
  account: "",
  scope: "All transactions",
  archive: false,
  descriptions: true,
};
const shared = bill(
  { ...entry("Shared", "=PRIVATE", "2026-12-01T00:00"), account: "Card" },
  { Me: 25001, A: 25000 },
  "Me",
);
const transfer = {
  ...entry("Transfer", "Move", "2026-12-31T23:59"),
  cash: -5000,
  account: "Card",
  to: "Cash",
};
const data = [
  transfer,
  shared,
  { ...shared, date: "2027-01-01T00:00" },
  { ...shared, date: "2026-11-30T23:59" },
];
test("inclusive dates, shared spending, transfer legs and exact CSV", () => {
  const result = transactions(data, options);
  assert.equal(result.rows.length, 2);
  assert.equal(result.spend, 25001);
  assert.equal(result.cash, -50001);
  assert.equal(transactions(data, { ...options, account: "Cash" }).cash, 5000);
  assert.equal(
    transactions(data, { ...options, account: "Card" }).cash,
    -55001,
  );
  const csv = transactionsCsv(result);
  assert.match(csv, /'=PRIVATE/);
  assert.match(csv, /500.01,250.01,0.00,-500.01,250.00/);
  assert.doesNotMatch(
    transactionsCsv(transactions(data, { ...options, descriptions: false })),
    /PRIVATE/,
  );
});
test("archive is opt in and the spending filter omits transfers", async () => {
  const archived = {
    ...entry("Past advance", "Old", "2026-12-02T13:10"),
    archive: true,
    source: ["", "(-) Expense", "60.80"],
  };
  assert.equal(transactions([archived], options).rows.length, 0);
  assert.equal(
    transactions([archived], { ...options, archive: true }).rows[0].amount,
    6080,
  );
  const spending = transactions(data, { ...options, scope: "My spending" });
  assert.equal(spending.rows.length, 1);
  const pdf = await PDFDocument.load(
    await transactionsPdf(spending, "2026-12-31T23:59"),
  );
  assert.equal(pdf.getPageCount(), 1);
});
