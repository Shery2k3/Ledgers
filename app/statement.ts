import { type Book, type Entry, dues, signedImport, sum } from "./ledger.ts";

export function personHistory(entries: Entry[], person: string) {
  return entries.filter(
    (e) =>
      Object.hasOwn(e.debts, person) ||
      (e.archive && (e.historyAccount ?? e.source?.[4]) === "Debt " + person),
  );
}

function description(e: Entry) {
  if (e.title !== e.kind) return e.title;
  if (["I owe", "Opening debt"].includes(e.kind)) return "Opening balance";
  if (["Lent", "Borrowed"].includes(e.kind)) return "Loan";
  return e.title;
}

// Positive balances are payable by the recipient of the statement.
export function statement(
  book: Book,
  person: string,
  includeHistory: boolean,
  mine = false,
) {
  const direction = mine ? -1 : 1;
  const items = dues(book, person).map(({ e, left }) => ({
    e,
    left: left * direction,
  }));
  const open = items.map(({ e, left }) => ({
    date: e.date,
    title: description(e),
    amount: Math.abs(left),
    detail: left > 0 ? "You owe" : "Owed to you",
  }));
  const owed = sum(items.map(({ left }) => Math.max(0, left)));
  const credit = sum(items.map(({ left }) => Math.max(0, -left)));
  const history = includeHistory
    ? personHistory(book.entries, person)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((e) => {
          if (e.archive) {
            const n = signedImport(e);
            return {
              date: e.date,
              title: e.title,
              detail: n > 0 ? "Past repayment" : "Past advance",
              amount: Math.abs(n),
              archive: true,
            };
          }
          const n = e.debts[person] * direction;
          if (e.payments && n === 0)
            return {
              date: e.date,
              title: "Offset",
              detail: "Both balances reduced",
              amount: sum(Object.values(e.payments).filter((x) => x > 0)),
            };
          return {
            date: e.date,
            title: e.payments ? "Repayment" : description(e),
            detail: e.payments
              ? n < 0
                ? "You paid"
                : "You received"
              : n > 0
                ? "You owed"
                : "Owed to you",
            amount: Math.abs(n),
          };
        })
    : [];
  return {
    person,
    mine,
    owed,
    credit,
    open,
    history: history.filter((r) => !r.archive),
    archive: history.filter((r) => r.archive),
  };
}
