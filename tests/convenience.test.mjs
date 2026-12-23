import test from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  entry,
  transfer,
  balance,
  defaultAccount,
  repeatable,
  withdrawal,
} from "../app/ledger.ts";
import { calculate } from "../app/calculator.ts";
import { validate, pack, unpack } from "../app/backup.ts";
import { transactions, transactionsCsv } from "../app/transactions.ts";
import { report } from "../app/report.ts";
import { interpret } from "../app/quick/interpret.ts";

const accounts = ["Card", "Cash"];
const base = {
  ...entry("Transfer", "ATM withdrawal", "2026-12-01T11:00"),
  account: "Card",
};
const move = (fee) => transfer(base, "Cash", 1000000, fee, initial.categories);

test("a fee stays on the source through export, backup and restore", async () => {
  const book = { ...initial, entries: [move("23.45")] };
  const restored = await unpack(
    await pack(book, "test password"),
    "test password",
  );
  assert.deepEqual(restored, book);
  assert.equal(balance(book, "Card"), -1002345);
  assert.equal(balance(book, "Cash"), 1000000);
  const options = {
    from: "2026-12-01",
    to: "2026-12-01",
    scope: "All transactions",
    account: "",
  };
  const all = transactions(book.entries, options);
  assert.equal(all.cash, -2345);
  assert.match(transactionsCsv(all), /10000.00,23.45,0.00,-23.45/);
  const cash = transactions(book.entries, { ...options, account: "Cash" });
  assert.equal(cash.spend, 0);
  assert.equal(cash.cash, 1000000);
  assert.equal(
    transactions(book.entries, { ...options, account: "Card" }).cash,
    -1002345,
  );
  for (const metric of ["My spending", "Total paid"]) {
    const totals = report(book.entries, metric, options.from, options.to);
    assert.equal(totals.total, 2345);
    assert.equal(totals.outflows, 2345);
  }
  assert.equal(
    balance(validate({ ...initial, entries: [move("")] }), "Cash"),
    1000000,
  );
  assert.throws(() => move("-5"));
  assert.throws(() => move("0.001"));
  assert.throws(() =>
    validate({ ...book, entries: [{ ...move("1"), cash: -100 }] }),
  );
});
test("calculator preserves exact intermediate values, applies precedence and rounds once", () => {
  assert.equal(calculate("100 ÷ 3 × 3"), "100.00");
  assert.equal(calculate("10+20*3−5"), "65.00");
  assert.equal(calculate("0.01/2"), "0.01");
  assert.equal(calculate("0.1+0.2"), "0.30");
  for (const text of ["1/0", "2-2", "2+", "1.234", "99999999999+1", "alert(1)"])
    assert.throws(() => calculate(text));
});
test("withdrawal only preselects an unambiguous cash destination and source", () => {
  assert.deepEqual(withdrawal(["Cash", "Bank"]), {
    account: "Bank",
    to: "Cash",
  });
  assert.deepEqual(withdrawal(["Cash", "Bank", "Card"]), {
    account: "",
    to: "Cash",
  });
  assert.deepEqual(withdrawal(["Card", "Wallet"]), { account: "Card", to: "" });
  assert.deepEqual(withdrawal(["Cash"]), { account: "", to: "Cash" });
});
test("account preference follows insertion order and respects explicit Quick Add accounts", () => {
  const expense = {
    ...entry("Expense", "Breakfast"),
    cash: -300,
    spend: 300,
    category: "Food",
    account: "Cash",
  };
  const book = {
    ...initial,
    entries: [
      { ...expense, account: "Card" },
      { ...expense, date: "2020-01-01T10:00" },
      { ...expense, account: "gone" },
    ],
  };
  for (const override of [
    { archive: true },
    { source: [] },
    { category: "Opening Balance" },
    { kind: "Shared" },
    { kind: "Repayment" },
    { debts: { A: 1 } },
  ]) {
    const row = { ...expense, account: "Card", ...override };
    assert.equal(repeatable(row), false);
    book.entries.push(row);
  }
  assert.ok(repeatable(move("3")));
  assert.equal(defaultAccount(book, accounts, "Expense", true), "Cash");
  assert.equal(defaultAccount(book, accounts, "Income", true), "Card");
  assert.equal(defaultAccount(book, accounts, "Expense", false), "Card");
  const quick = (text) =>
    interpret(
      text,
      book,
      accounts,
      initial.categories,
      [],
      undefined,
      undefined,
      true,
    );
  assert.equal(quick("KFC burger 500").account, "Cash");
  assert.equal(quick("KFC burger 500 Card").account, "Card");
});
