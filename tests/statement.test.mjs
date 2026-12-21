import test from "node:test";
import assert from "node:assert/strict";
import { initial, bill, entry, settle } from "../app/ledger.ts";
import { statement } from "../app/statement.ts";
import { statementPdf } from "../app/statementPdf.ts";
import { PDFDocument } from "pdf-lib";

test("statement separates directions and only includes the recipient's share", () => {
  const shared = bill(
    entry("Shared", "Lunch"),
    { Me: 8000, A: 5501, Other: 9000 },
    "Me",
  );
  const credit = { ...entry("Borrowed", ""), debts: { A: -2500 } };
  const b = {
    ...initial,
    entries: [
      shared,
      credit,
      { ...entry("Lent", "Private"), debts: { Other: 321 } },
    ],
  };
  b.entries.push(settle(b, "A", 1000, "Cash", [shared.id]));
  b.entries.push(settle(b, "A", 2000, "", [shared.id, credit.id], true));
  const short = statement(b, "A", false);
  assert.deepEqual([short.owed, short.credit], [2501, 500]);
  assert.deepEqual(short.history, []);
  const full = statement(b, "A", true);
  assert.deepEqual(
    full.history.map((r) => r.amount),
    [5501, 2500, 1000, 2000],
  );
  const mine = statement(b, "A", true, true);
  assert.deepEqual([mine.owed, mine.credit], [500, 2501]);
  assert.deepEqual(mine.open.map((r) => r.detail).sort(), [
    "Owed to you",
    "You owe",
  ]);
  assert.deepEqual(
    mine.history.map((r) => r.detail),
    ["Owed to you", "You owed", "You received", "Both balances reduced"],
  );
  assert.deepEqual(
    full.history.map((r) => r.detail),
    ["You owed", "Owed to you", "You paid", "Both balances reduced"],
  );
  assert.doesNotMatch(JSON.stringify(full), /Other|Private|Cash/);
  b.entries.push(settle(b, "A", 2501, "Cash", [shared.id]));
  assert.deepEqual(
    statement(b, "A", false).open.map((r) => r.amount),
    [500],
  );
});

test("matching archived debt accounts are history only", () => {
  const archived = {
    ...entry("Past advance", "Deposit"),
    archive: true,
    source: ["", "(-) Expense", "500", "Food", "Debt A", ""],
    correctedAmount: -25001,
  };
  const b = {
    ...initial,
    entries: [archived, { ...archived, historyAccount: "Debt B" }],
  };
  assert.equal(statement(b, "A", false).archive.length, 0);
  const full = statement(b, "A", true);
  assert.deepEqual(
    full.archive.map((r) => r.amount),
    [25001],
  );
  assert.equal(full.owed, 0);
});

test("long statements paginate", async () => {
  const b = {
    ...initial,
    entries: Array.from({ length: 60 }, () => ({
      ...entry("Lent", "Trip"),
      debts: { A: 123 },
    })),
  };
  const pdf = await PDFDocument.load(
    await statementPdf(statement(b, "A", true), "2026-04-04"),
  );
  assert.ok(pdf.getPageCount() > 4);
});
