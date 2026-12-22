import test from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  entry,
  settle,
  balance,
  dues,
  checkAllocations,
  convert,
} from "../app/ledger.ts";
import { validate } from "../app/backup.ts";
import { statement, editPerson, deletePerson } from "../app/statement.ts";

for (const sign of [1, -1]) {
  test("overpayment, partial refund and offset, direction " + sign, () => {
    const debt = { ...entry("Opening debt", ""), debts: { A: 14500 * sign } };
    const b = { ...initial, people: { A: true }, entries: [debt] };
    assert.throws(() => settle(b, "A", 20000 * sign, "Card", []));
    assert.throws(() => settle(b, "A", 20000, "", [debt.id], true));
    const payment = settle(b, "A", 20000 * sign, "Card", [debt.id]);
    b.entries.push(payment);
    assert.equal(balance(b, "Card"), 20000 * sign);
    assert.equal(payment.spend + payment.income, 0);
    assert.equal(payment.payments[debt.id], 14500 * sign);
    assert.deepEqual(
      dues(b, "A").map((d) => d.left),
      [-5500 * sign],
    );
    assert.equal(statement(b, "A", true).open[0].title, "Overpayment");
    assert.throws(() =>
      validate({ ...b, entries: [debt, { ...payment, overpayment: 1 }] }),
    );
    b.entries.push(settle(b, "A", -500 * sign, "Card", [payment.id]));
    assert.throws(() =>
      checkAllocations(b, { ...payment, overpayment: undefined }),
    );
    assert.equal(dues(validate(b), "A")[0].left, -5000 * sign);
    const other = { ...entry("Opening debt", ""), debts: { A: 5000 * sign } };
    b.entries.push(other);
    b.entries.push(settle(b, "A", 5000, "", [payment.id, other.id], true));
    assert.deepEqual(dues(validate(b), "A"), []);
    assert.equal(balance(b, "Card"), 19500 * sign);
  });
}
test("rename preserves linked payments and imported sources, delete only unused people", () => {
  const debt = { ...entry("Shared", "Dinner"), debts: { A: 500, B: 100 } };
  const archive = convert(
    ["Oct 02, 2026 2:55 AM", "(-) Expense", "100", "Food", "Debt A", ""],
    true,
  );
  const b = {
    ...initial,
    people: { A: true, B: true, Test: true },
    entries: [debt, archive],
  };
  b.entries.push(settle(b, "A", 700, "Card", [debt.id]));
  assert.throws(() => editPerson(b, "A", "b", true));
  const next = validate(editPerson(b, "A", "Alex", false));
  assert.equal(next.people.Alex, false);
  assert.equal(next.entries[1].source[4], "Debt A");
  assert.equal(statement(next, "Alex", true).archive.length, 1);
  assert.equal(next.entries[2].title, "Alex paid you");
  assert.equal(dues(next, "Alex")[0].left, -200);
  assert.throws(() => deletePerson(next, "Alex"));
  assert.deepEqual(deletePerson(next, "Test").people, { Alex: false, B: true });
  assert.equal(b.people.A, true);
});
