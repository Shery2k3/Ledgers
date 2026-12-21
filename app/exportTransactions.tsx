import { useState, useRef } from "react";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { Download } from "lucide-react";
import { type Book, stamp, formatMoney } from "./ledger";
import { transactions, transactionsCsv } from "./transactions";
import { useChoices } from "./preferences";

export function ExportTransactions({
  book,
  close,
  hidden,
}: {
  book: Book;
  close: () => void;
  hidden: boolean;
}) {
  const today = stamp().slice(0, 10);
  const month = today.slice(0, 7) + "-01";
  const first = book.entries.reduce(
    (d, e) => (e.date.slice(0, 10) < d ? e.date.slice(0, 10) : d),
    today,
  );
  const last = book.entries.reduce(
    (d, e) => (e.date.slice(0, 10) > d ? e.date.slice(0, 10) : d),
    today,
  );
  const [period, setPeriod] = useState("This month");
  const [from, start] = useState(month),
    [to, end] = useState(today);
  const [account, selectAccount] = useState(""),
    [scope, selectScope] = useState("All transactions");
  const [archive, setArchive] = useState(false),
    [descriptions, setDescriptions] = useState(true);
  const [format, setFormat] = useState("PDF"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const { accounts } = useChoices();
  const root = useRef<HTMLFormElement>(null);
  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".exportFormat button", {
          scale: 0.98,
          opacity: 0.7,
          y: 3,
          duration: 0.18,
          stagger: 0.035,
          clearProps: "opacity,transform",
        });
      });
      return () => media.revert();
    },
    { scope: root },
  );
  function range(value: string) {
    setPeriod(value);
    if (value === "Last month") {
      const previous = new Date(month + "T00:00:00Z");
      previous.setUTCDate(0);
      const day = previous.toISOString().slice(0, 10);
      start(day.slice(0, 7) + "-01");
      end(day);
    } else if (value === "All time") {
      start(first);
      end(last);
    } else if (value === "This month") {
      start(month);
      end(today);
    }
  }
  const valid = from && to && from <= to;
  const data = transactions(book.entries, {
    from,
    to,
    account,
    scope,
    archive: archive && scope === "All transactions",
    descriptions,
  });
  async function download() {
    if (busy || !valid || !data.rows.length) return;
    setBusy(true);
    setError(false);
    try {
      const file =
        format === "PDF"
          ? new Blob(
              [
                new Uint8Array(
                  await (
                    await import("./statementPdf")
                  ).transactionsPdf(data, stamp()),
                ),
              ],
              { type: "application/pdf" },
            )
          : new Blob([transactionsCsv(data)], {
              type: "text/csv;charset=utf-8",
            });
      if (!root.current) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download =
        "Ledgers-" + from + "-to-" + to + "." + format.toLowerCase();
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      close();
    } catch {
      setError(true);
      setBusy(false);
    }
  }
  return (
    <form
      ref={root}
      className="exportForm"
      onSubmit={(e) => {
        e.preventDefault();
        void download();
      }}
    >
      <fieldset disabled={busy}>
        <div className="choiceBar periods" role="group" aria-label="Period">
          {["This month", "Last month", "All time", "Custom dates"].map((v) => (
            <button
              type="button"
              key={v}
              aria-pressed={period === v}
              onClick={() => range(v)}
            >
              {v}
            </button>
          ))}
        </div>
        <div className="exportPair">
          <label>
            From
            <input
              type="date"
              required
              value={from}
              onChange={(e) => {
                setPeriod("Custom dates");
                start(e.target.value);
              }}
            />
          </label>
          <label>
            To
            <input
              type="date"
              required
              value={to}
              onChange={(e) => {
                setPeriod("Custom dates");
                end(e.target.value);
              }}
            />
          </label>
        </div>
        <div className="exportPair">
          <label>
            Account
            <select
              value={account}
              onChange={(e) => selectAccount(e.target.value)}
            >
              <option value="">All accounts</option>
              {accounts.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <label>
            Include
            <select value={scope} onChange={(e) => selectScope(e.target.value)}>
              {["All transactions", "My spending", "Income"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={descriptions}
            onChange={(e) => setDescriptions(e.target.checked)}
          />
          Include descriptions
        </label>
        {scope === "All transactions" &&
          book.entries.some((e) => e.archive) && (
            <label className="check">
              <input
                type="checkbox"
                checked={archive}
                onChange={(e) => setArchive(e.target.checked)}
              />
              Include archived imports
            </label>
          )}
        <div className="exportPair exportFormat">
          {["PDF", "CSV"].map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={f === format}
              onClick={() => setFormat(f)}
            >
              {f}
              <small>{f === "PDF" ? "Statement" : "Spreadsheet"}</small>
            </button>
          ))}
        </div>
      </fieldset>
      <div role="status">
        {!valid ? (
          <small className="red">
            Choose a start date on or before the end date.
          </small>
        ) : !data.rows.length ? (
          <small>
            No matching transactions. Try a different period or filter.
          </small>
        ) : (
          <>
            <strong>
              {data.rows.length}{" "}
              {data.rows.length === 1 ? "transaction" : "transactions"}
            </strong>
            <small>
              {hidden
                ? "The download includes exact amounts."
                : "Income " +
                  formatMoney(data.income, true) +
                  " · Spending " +
                  formatMoney(data.spend, true)}
            </small>
          </>
        )}
      </div>
      {error && (
        <small role="alert" className="red">
          Couldn’t create this file. Try a shorter date range or CSV.
        </small>
      )}
      <button
        type="submit"
        className="primary"
        disabled={busy || !valid || !data.rows.length}
      >
        <Download />
        {busy ? "Preparing file…" : "Download " + format}
      </button>
    </form>
  );
}
