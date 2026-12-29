import test from "node:test";
import assert from "node:assert/strict";
import {
  activityAmount,
  balance,
  bill,
  entry,
  initial,
  position,
  settle,
  settleAll,
  transfer,
} from "../app/ledger.ts";
import { validate } from "../app/backup.ts";
import { transactions } from "../app/transactions.ts";
import { report } from "../app/report.ts";
import { statement } from "../app/statement.ts";

const date = "2026-12-29T12:00";
const book = () => ({ ...initial, people: { A: true, B: false }, entries: [] });
const loan = (amount) => ({
  ...entry(amount > 0 ? "Lent" : "Borrowed", "Loan", date),
  account: "Card",
  cash: -amount,
  debts: { A: amount },
});
const food = (cost) =>
  bill(
    { ...entry("Friend paid", "Food", date), category: "Food" },
    { Me: cost },
    "A",
  );
const options = {
  from: "2026-12-01",
  to: "2026-12-31",
  account: "",
  scope: "All transactions",
  archive: false,
  descriptions: true,
};

test("repeated friend-paid meals reduce net once each, settlement only converts debt to cash", () => {
  let b = book();
  let start = 0;
  for (const [cost, lent] of [
    [26000, 65900],
    [15000, 50000],
    [10000, 20000],
  ]) {
    b.entries.push(food(cost));
    assert.deepEqual(position(b), {
      cash: start,
      owed: 0,
      owe: cost,
      net: start - cost,
    });
    b.entries.push(loan(lent));
    assert.deepEqual(position(b), {
      cash: start - lent,
      owed: lent,
      owe: cost,
      net: start - cost,
    });
    b = validate(settleAll(b, "A", "Card", date));
    const [offset, payment] = b.entries.slice(-2);
    assert.equal(offset.cash, 0);
    assert.equal(activityAmount(offset), cost);
    assert.equal(payment.cash, lent - cost);
    start -= cost;
    assert.deepEqual(position(b), { cash: start, owed: 0, owe: 0, net: start });
  }
  const exported = transactions(b.entries, options);
  assert.deepEqual(
    exported.rows.filter((r) => r.kind === "Offset").map((r) => r.amount),
    [26000, 15000, 10000],
  );
  assert.equal(exported.cash, -51000);
  assert.equal(exported.spend, 51000);
  assert.equal(exported.income, 0);
  const analytics = report(b.entries, "My spending", options.from, options.to);
  assert.equal(analytics.total, 51000);
  assert.equal(analytics.inflows - analytics.outflows, -51000);
  assert.deepEqual(statement(b, "A", true).open, []);
});

test("settlements preserve net across partial payments, credits, borrowing, equal debts and fractional rupees", () => {
  for (const principal of [1, 49, 50, 99, 100, 999, 10000, 20001]) {
    for (const cost of [1, 49, 50, 99, 100, 999, 10000, 20001]) {
      for (const sign of [1, -1]) {
        for (const paid of [0, 1, principal, principal + 17]) {
          const b = book();
          const debt = loan(sign * principal);
          b.entries.push(debt, food(cost));
          if (paid)
            b.entries.push(settle(b, "A", sign * paid, "Cash", [debt.id]));
          const due = sign * (principal - paid) - cost;
          assert.equal(position(b).net, -cost);
          const after = validate(settleAll(b, "A", due ? "Cash" : "", date));
          assert.equal(balance(after, "Cash") - balance(b, "Cash"), due);
          assert.equal(balance(after, "Card"), balance(b, "Card"));
          assert.deepEqual(position(after), {
            cash: -cost,
            net: -cost,
            owed: 0,
            owe: 0,
          });
          assert.equal(transactions(after.entries, options).cash, -cost);
        }
      }
    }
  }
});

test("shared bills, transfers with fees and income reconcile across both accounts and people", () => {
  const b = book();
  const card = (kind) => ({ ...entry(kind, kind, date), account: "Card" });
  b.entries.push(
    { ...card("Income"), income: 50000, cash: 50000 },
    bill(card("Shared"), { Me: 101, A: 202, B: 303 }, "Me"),
    transfer(card("Transfer"), "Cash", 10000, "1.25", b.categories),
  );
  const net = 50000 - 101 - 125;
  assert.deepEqual(position(b), { cash: net - 505, owed: 505, owe: 0, net });
  const a = settleAll(b, "A", "Cash", date);
  assert.deepEqual(position(a), { cash: net - 303, owed: 303, owe: 0, net });
  const both = validate(settleAll(a, "B", "Card", date));
  assert.deepEqual(position(both), { cash: net, owed: 0, owe: 0, net });
  for (const account of ["Cash", "Card"]) {
    assert.equal(
      transactions(both.entries, { ...options, account }).cash,
      balance(both, account),
    );
  }
  assert.equal(transactions(both.entries, options).cash, net);
});
