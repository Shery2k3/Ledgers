import test from "node:test";
import assert from "node:assert/strict";
import {
  readCSV,
  convert,
  initial,
  bill,
  entry,
  dues,
  settle,
  settleAll,
  split,
  parse,
  formatMoney,
  balance,
} from "../app/ledger.ts";
test("settle all closes only this person's remaining shares and books only the net", () => {
  for (const owed of [0, 100, 301, 500]) {
    const meal = bill(
      { ...entry("Shared", "Lunch"), account: "Cash" },
      { Me: 500, A: 500, B: 500 },
      "Me",
    );
    const b = { ...initial, entries: [meal] };
    b.entries.push(settle(b, "A", 199, "Cash", [meal.id]));
    if (owed)
      b.entries.push(bill(entry("Friend paid", "Dinner"), { Me: owed }, "A"));
    const net = 301 - owed;
    const next = settleAll(b, "A", net ? "Cash" : "", meal.date);
    assert.deepEqual(dues(next, "A"), []);
    assert.deepEqual(dues(next, "B"), dues(b, "B"));
    assert.equal(balance(next, "Cash") - balance(b, "Cash"), net);
    assert.deepEqual(
      next.entries.slice(b.entries.length).map((e) => e.cash),
      [...(owed ? [0] : []), ...(net ? [net] : [])],
    );
    assert.throws(() => settleAll(next, "A", "Cash", meal.date));
  }
});
test("rounds in paisa, rejects overprecision", () => {
  assert.deepEqual(split(100, ["Me", "A", "B"], "Equal", {}), {
    Me: 34,
    A: 33,
    B: 33,
  });
  assert.throws(() => parse("0.001"));
  assert.deepEqual(split(50, ["Me", "A"], "Per person", {}), { Me: 50, A: 50 });
});
test("partial payment, offset and outstanding shares stay independent", () => {
  const meal = bill(
    { ...entry("Shared", "Lunch"), account: "Cash" },
    { Me: 500, A: 500, B: 500 },
    "Me",
  );
  const b = {
    ...initial,
    entries: [meal, bill(entry("Friend paid", "Dinner"), { Me: 150 }, "A")],
  };
  assert.equal(meal.spend, 500);
  assert.equal(balance(b, "Cash"), -1500);
  b.entries.push(settle(b, "A", 200, "Cash", [meal.id]));
  assert.equal(balance(b, "Cash"), -1300);
  assert.equal(b.entries[2].income, 0);
  assert.equal(settle(b, "A", 301, "Cash", [meal.id]).overpayment, -1);
  b.entries.push(
    settle(
      b,
      "A",
      150,
      "",
      b.entries.map((e) => e.id),
      true,
    ),
  );
  assert.deepEqual(
    dues(b, "A").map((d) => d.left),
    [150],
  );
  assert.equal(dues(b, "B")[0].left, 500);
  assert.equal(balance(b, "Cash"), -1300);
});
test("migration preserves quoted notes, flags repeats, excludes old debts", () => {
  const row =
    '"Oct 02, 2026 2:55 AM","(-) Expense","190.00","Social","Debt A","tea, fries" ';
  const data = readCSV(
    '"TIME","TYPE","AMOUNT","CATEGORY","ACCOUNT","NOTES" \r\n' +
      row +
      "\r\n" +
      row,
  );
  assert.ok(data[1].issue);
  const e = convert(data[0].fields, true);
  assert.equal(e.title, "tea, fries");
  assert.equal(e.date, "2026-10-02T02:55");
  assert.equal(e.cash + e.spend + e.income, 0);
  assert.deepEqual(e.debts, {});
  assert.equal(convert(data[0].fields, false).spend, 19000);
  assert.throws(() =>
    convert(["Feb 31, 2026 2:55 AM", ...data[0].fields.slice(1)], true),
  );
});

test("money display keeps paisa and rounds only when requested", () => {
  const values = Array(4).fill(parse("10.20"));
  assert.equal(formatMoney(values[0]), "Rs 10");
  assert.equal(formatMoney(values[0], true), "Rs 10.20");
  assert.equal(
    formatMoney(
      values.reduce((a, b) => a + b),
      true,
    ),
    "Rs 40.80",
  );
  assert.equal(formatMoney(-1), "Rs 0");
  assert.equal(formatMoney(-1, true), "\u2212Rs 0.01");
  assert.equal(formatMoney(-50), "\u2212Rs 1");
  assert.equal(formatMoney(123400, true), "Rs 1,234.00");
});

test("fractional paisa in averages never leak into the displayed fraction", () => {
  assert.equal(formatMoney(4626272 / 21, true), "Rs 2,202.99");
  assert.equal(formatMoney(4626272 / 40, true), "Rs 1,156.57");
  assert.equal(formatMoney(999.5, true), "Rs 10.00");
  assert.equal(formatMoney(-999.5, true), "\u2212Rs 10.00");
  assert.equal(formatMoney(-0.4, true), "Rs 0.00");
  assert.equal(formatMoney(149.9), "Rs 1");
});
