import Papa from "papaparse";
import { type Entry, sum, signedImport, transferred } from "./ledger.ts";

export type Filters = {
  from: string;
  to: string;
  account: string;
  scope: string;
  archive: boolean;
  descriptions: boolean;
};

export function transactions(entries: Entry[], filters: Filters) {
  const { from, to, account, scope, archive, descriptions } = filters;
  const rows = entries
    .filter((e) => {
      const day = e.date.slice(0, 10);
      return (
        day >= from &&
        day <= to &&
        (archive || !e.archive) &&
        (!account || e.account === account || e.to === account) &&
        (scope === "All transactions" ||
          (scope === "My spending"
            ? e.spend > 0 && e.to !== account
            : e.income > 0))
      );
    })
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => {
      const transfer = e.kind === "Transfer";
      const offset = e.kind === "Offset";
      const cash = transfer
        ? !account
          ? -e.spend || 0
          : e.to === account
            ? transferred(e)
            : e.cash
        : e.cash;
      const debt = sum(Object.values(e.debts));
      const amount = offset
        ? sum(Object.values(e.payments ?? {}).filter((x) => x > 0))
        : transfer
          ? transferred(e)
          : e.source
            ? Math.abs(signedImport(e))
            : Math.abs(e.cash || e.spend || debt);
      const kind = e.archive ? "Archived" : e.kind;
      const title = descriptions ? e.title : e.category || kind;
      const detail = transfer
        ? e.account + " → " + e.to
        : [kind, e.account].filter(Boolean).join(" · ");
      return {
        date: e.date,
        title,
        kind,
        detail,
        amount,
        account: e.account,
        to: e.to || "",
        category: e.category,
        cash,
        spend: transfer && account === e.to ? 0 : e.spend,
        income: e.income,
        debt,
      };
    });
  return {
    rows,
    filters,
    income: sum(rows.map((r) => r.income)),
    spend: sum(rows.map((r) => r.spend)),
    cash: sum(rows.map((r) => r.cash)),
  };
}

export type Transactions = ReturnType<typeof transactions>;

export function transactionsCsv({ rows }: Transactions) {
  const decimal = (paisa: number) => (paisa / 100).toFixed(2);
  // Only escape user text. Signed amounts must remain numeric in spreadsheets.
  const safe = (s: string) =>
    /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(s) ? "'" + s : s;
  return (
    "\uFEFF" +
    Papa.unparse([
      [
        "Date",
        "Time",
        "Description",
        "Type",
        "Category",
        "Account",
        "Transfer to",
        "Amount (PKR)",
        "Personal spending (PKR)",
        "Income (PKR)",
        "Cash change (PKR)",
        "Net receivable change (PKR)",
      ],
      ...rows.map((r) => [
        r.date.slice(0, 10),
        r.date.slice(11, 16),
        ...[r.title, r.kind, r.category, r.account, r.to].map(safe),
        ...[r.amount, r.spend, r.income, r.cash, r.debt].map(decimal),
      ]),
    ])
  );
}
