import assert from "node:assert/strict";
import test from "node:test";
import { initial, entry } from "../app/ledger.ts";
import { interpret, maskText } from "../app/quick/interpret.ts";
import { suggestions } from "../app/quick/language.ts";
import { classify, validateHint } from "../app/quick/provider.ts";
const b = {
  ...initial,
  accounts: { Card: 0, Cash: 0, HBL: 0 },
  people: { Arsal: true, Arsalan: true, Ali: true, Sara: true },
  entries: [
    { ...entry("Lent", "Lunch"), debts: { Arsal: 100000 } },
    { ...entry("Borrowed", "Dinner"), debts: { Sara: -200000 } },
  ],
};
function draft(text, book = b, hint) {
  return interpret(
    text,
    book,
    Object.keys(book.accounts),
    book.categories,
    undefined,
    "2026-01-01T01:23",
    hint,
  );
}
test("PKR formats, split totals and calendar boundaries", () => {
  for (const [s, n] of [
    ["had kfc burger 500", "500"],
    ["chai Rs 150.50", "150.5"],
    ["petrol 3k", "3000"],
    ["chai dedh sau", "150"],
    ["salary 1.5 lakh", "150000"],
    ["dinner 1,20,000", "120000"],
    ["2 burgers 500", "500"],
    ["fuel 2 hazaar", "2000"],
    ["bijli ke 3900 K-Electric ne khud kaat liye", "3900"],
  ])
    assert.equal(draft(s).amount, n, s);
  assert.equal(draft("kal chai pi 100").date, "2025-12-31T01:23");
  assert.equal(draft("chai 20 Dec 2025 100").date, "2025-12-20T01:23");
  assert.equal(draft("dinner 3000 split with Arsal and Ali").each, false);
  assert.equal(draft("chai 120 each with Ali").each, true);
  assert.equal(draft("ATM HBL 500").to, "Cash");
  assert.equal(draft("moved 200 to Cash from HBL").account, "HBL");
  assert.equal(draft("Arsal ne 1300 wapis diye").overpayment, 30000);
});
  const q = draft("KFC burger khaya 500 ka 21 december ko 10 baje");
  assert.deepEqual(
    q.times.map((t) => draft(t.value).date),
    ["2025-12-21T10:00", "2025-12-21T22:00"],
  );
  for (const t of ["10pm", "10:00 PM", "raat ko 10 baje", "22:00"]) {
    const row = draft("KFC burger khaya 500 21 Dec " + t);
    assert.equal(row.amount, "500");
    assert.equal(row.date, "2025-12-21T22:00");
    assert.equal(row.title, "KFC burger");
  }
  assert.equal(draft("chai 150 yesterday 12:05am").date, "2025-12-31T00:05");
  for (const bad of ["31 Feb", "24:10", "13pm", "10pm 11pm", "21 Dec 22 Dec"])
    assert.ok(draft("chai 100 " + bad).error);
});
test("who owes whom and direction of repayments", () => {
  for (const [s, kind] of [
    ["arsal ko 1k udhar diye", "lent"],
    ["loaned arsal 1000", "lent"],
    ["arsal ne mujh se 1k udhar liye", "lent"],
    ["Arsal ne mujhe 500 udhar diye", "borrowed"],
    ["Arsal gave me a loan of 500", "borrowed"],
    ["Arsal took a loan from me 500", "lent"],
    ["ali se 1k qarz liya", "borrowed"],
    ["Arsal ne 500 wapis diye", "repayment_in"],
    ["Sara ko 500 wapis diye", "repayment_out"],
    ["Sara covered my lunch 350", "friend_paid"],
  ])
    assert.equal(draft(s).intent, kind, s);
});
test("no silent financial guesses", () => {
  for (const s of [
    "arsal 1000",
    "Arsl ko 500 udhar diye",
    "Arsal ko 500 nahi diye",
    "kal chai 100",
    "tea 2.999",
    "petrol -500",
    "tea 3,00",
    "ATM HBL 500 fee 35",
    "Ali paid me back 500",
    "KFC 500 chai 100",
    "paid rent tomorrow 20000",
    "salary 100 USD",
    "dinner 2 burgers",
    "tea 500 300",
    "chai 500 plus 1k",
    "HBL to HBL 100 transfer",
    "chai 1.5k + 35",
  ])
    assert.ok(draft(s).error, s);
  assert.equal(suggestions("Arsl", b)[0].label, "Arsal");
  assert.equal(suggestions("arsal 50", b).length, 0);
});
test("learning from current Book respects exceptions and explicit accounts", () => {
  const row = {
    ...entry("Expense", "Nayab"),
    spend: 50000,
    cash: -50000,
    account: "HBL",
    category: "Food",
  };
  const book = { ...b, entries: [row, { ...row, id: "2" }] };
  assert.equal(draft("Nayab 500", book).category, "Food");
  assert.equal(draft("Nayab 500", book).account, "HBL");
  assert.equal(draft("Nayab 500 Cash", book).account, "Cash");
  assert.ok(draft("Nayab 500", b).error);
});
test("Cloudflare may suggest only a type and category", async () => {
  const text = maskText("Arsal ko HBL se 500", b);
  assert.doesNotMatch(text, /Arsal|HBL/i);
  const expected = { intent: "expense", category: "Shopping" };
  for (const response of [expected, JSON.stringify(expected)]) {
    const result = await classify(
      "misc 500",
      "test",
      "fake",
      async (url, init) => {
        assert.match(url, /ai\/run/);
        assert.equal(JSON.parse(init.body).messages[1].content, "misc 500");
        return Response.json({ result: { response } });
      },
    );
    assert.deepEqual(result, expected);
  }
  assert.equal(validateHint({ ...expected, amount: 100 }), undefined);
  assert.equal(validateHint({ ...expected, intent: "delete" }), undefined);
  assert.equal(draft("Nayab 500", b, expected).category, "Shopping");
  assert.ok(draft("Nayab 500 120", b, expected).error);
  await assert.rejects(
    classify("x", "test", "fake", async () =>
      Response.json({}, { status: 429 }),
    ),
  );
});

test("dated and timed entries keep the clock out of the amount", () => {
  const exact = draft("KFC burger khaya 1000 10 Dec 11pm");
  assert.equal(exact.amount, "1000");
  assert.equal(exact.date, "2025-12-10T23:00");
  assert.equal(exact.title, "KFC burger");
  assert.equal(
    draft("Paid 860.75 for noodles on December 10 at 11 pm").date,
    "2025-12-10T23:00",
  );
  assert.equal(draft("chai pi 120 raat 12 baje").date, "2026-01-01T00:00");
  assert.equal(
    draft("chai 125 aaj 11pm").error?.includes("already happened"),
    true,
  );
  assert.equal(draft("paid 740 for tea yesterday at 9").times.length, 2);
  for (const input of [
    "chai 230 10/12 11pm",
    "chai 90 raat 9am",
    "chai 80 0 baje",
  ])
    assert.ok(draft(input).error, input);
});

