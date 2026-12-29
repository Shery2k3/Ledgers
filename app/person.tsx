import { useRef, useState } from "react";
import { Download, ChevronDown, Pencil } from "lucide-react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import {
  type Book,
  type Entry,
  settlementSummary,
  originalDue,
  signedImport,
  stamp,
  offsetAmount,
} from "./ledger";
import { personHistory, statement } from "./statement";

export function ExportStatement({
  book,
  person,
  close,
}: {
  book: Book;
  person: string;
  close: () => void;
}) {
  const [mine, setMine] = useState(false);
  const [history, setHistory] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  async function download() {
    setBusy(true);
    setError(false);
    try {
      const { statementPdf } = await import("./statementPdf");
      const now = stamp();
      const bytes = await statementPdf(
        statement(book, person, history, mine),
        now,
      );
      if (!root.current) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
      );
      link.download =
        [
          "Statement",
          person.replace(/[^\p{L}\p{N} -]/gu, "").slice(0, 60),
          history ? "history" : "outstanding",
          mine ? "mine" : "recipient",
          now.slice(0, 10),
        ].join("-") + ".pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      close();
    } catch {
      setError(true);
      setBusy(false);
    }
  }
  return (
    <div className="stack" ref={root}>
      <div>
        <h3>{person}</h3>
        <div
          className="choiceBar viewpoint"
          role="group"
          aria-label="Statement viewpoint"
        >
          {[false, true].map((self) => (
            <button
              type="button"
              key={String(self)}
              disabled={busy}
              aria-pressed={mine === self}
              onClick={() => setMine(self)}
            >
              {self ? "My view" : "Their view"}
            </button>
          ))}
        </div>
        <small aria-live="polite">
          {mine ? (
            "For your records. Balances are shown from your side."
          ) : (
            <>In the PDF, &ldquo;you&rdquo; means {person}.</>
          )}
        </small>
      </div>
      <div className="statementOptions">
        {[false, true].map((all) => (
          <label key={String(all)} className="check">
            <input
              type="radio"
              name="scope"
              disabled={busy}
              checked={history === all}
              onChange={() => setHistory(all)}
            />
            <span>
              {all ? "Include history" : "Outstanding only"}
              <small>
                {all
                  ? "Also list settled items, payments, offsets and archived entries."
                  : "Show the current balance and remaining amounts on open items."}
              </small>
            </span>
          </label>
        ))}
      </div>
      <small>
        The PDF includes amounts and entry descriptions. Review it before
        sharing.
      </small>
      {error && (
        <aside role="alert">Couldn’t create the PDF. Please try again.</aside>
      )}
      <button className="primary" disabled={busy} onClick={download}>
        <Download />
        {busy ? "Preparing PDF…" : "Download PDF"}
      </button>
    </div>
  );
}

type PersonProps = {
  book: Book;
  person: string;
  entries: Entry[];
  fmt: (n: number) => string;
  day: (s: string) => string;
  settleAll: () => void;
  pay: (dir: number, id?: string) => void;
  view: (id: string) => void;
  edit: () => void;
  paid: () => void;
};
export function Person({
  book,
  person,
  entries,
  fmt,
  day,
  pay,
  settleAll,
  view,
  edit,
  paid,
}: PersonProps) {
  const { open, receive, owe, net } = settlementSummary(book, person);
  const history = personHistory(entries, person);
  const [all, setAll] = useState(!open.length);
  const [limit, setLimit] = useState(40);
  const root = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".personList", {
          opacity: 0,
          scale: 0.99,
          y: 5,
          duration: 0.2,
          clearProps: "transform,opacity",
        });
      });
      return () => media.revert();
    },
    { scope: root, dependencies: [all], revertOnUpdate: true },
  );
  return (
    <section className="personDetail" ref={root}>
      <div className="card personSummary">
        <div className="row">
          <span aria-live="polite">
            {net > 0
              ? "They owe you"
              : net < 0
                ? "You owe them"
                : open.length
                  ? "Even balance"
                  : "All settled"}
          </span>
          <button
            className="link"
            onClick={edit}
            aria-label="Edit person"
            title="Edit person"
          >
            <Pencil size={16} />
          </button>
        </div>
        <strong
          className={"netAmount" + (net > 0 ? " green" : net < 0 ? " red" : "")}
        >
          {fmt(Math.abs(net))}
        </strong>
        {open.length > 0 ? (
          <>
            <button className="primary settleAll" onClick={settleAll}>
              Settle all
            </button>
            <details className="balanceActions">
              <summary>
                More options <ChevronDown size={16} />
              </summary>
              {receive > 0 && (
                <button onClick={() => pay(1)}>
                  Receive <strong>{fmt(receive)}</strong>
                </button>
              )}
              {owe > 0 && (
                <button onClick={() => pay(-1)}>
                  Pay <strong>{fmt(owe)}</strong>
                </button>
              )}
              {receive > 0 && owe > 0 && (
                <button onClick={() => pay(0)}>Offset balances</button>
              )}
              <button onClick={paid}>They paid for me</button>
            </details>
          </>
        ) : (
          <button className="link paidForMe" onClick={paid}>
            They paid for me
          </button>
        )}
      </div>
      <div className="card personItems">
        <div className="personSwitch">
          <button aria-pressed={!all} onClick={() => setAll(false)}>
            Outstanding ({open.length})
          </button>
          <button aria-pressed={all} onClick={() => setAll(true)}>
            History
          </button>
        </div>
        <div className="personList">
          {all
            ? history.slice(0, limit).map((e) => {
                const offset = e.payments && e.debts[person] === 0;
                const n = e.archive
                  ? signedImport(e)
                  : offset
                    ? offsetAmount(e)
                    : e.debts[person];
                return (
                  <button
                    className="line"
                    key={e.id}
                    onClick={() => view(e.id)}
                  >
                    <div>
                      {e.title}
                      <small>{day(e.date)}</small>
                    </div>
                    <strong>
                      {fmt(Math.abs(n))}
                      <small>
                        {e.archive
                          ? n > 0
                            ? "Past repayment"
                            : "Past advance"
                          : offset
                            ? "Offset"
                            : e.payments
                              ? n < 0
                                ? "Received"
                                : "Paid"
                              : n > 0
                                ? "They owed"
                                : "You owed"}
                      </small>
                    </strong>
                  </button>
                );
              })
            : open.map(({ e, left }) => {
                const applied =
                  Math.abs(originalDue(e, person)) - Math.abs(left);
                return (
                  <div className="line" key={e.id}>
                    <div>
                      {e.overpayment ? "Overpayment" : e.title}
                      <small>
                        {day(e.date)}
                        {applied > 0 && " · " + fmt(applied) + " settled"}
                      </small>
                    </div>
                    <strong className={left > 0 ? "green" : "red"}>
                      {fmt(Math.abs(left))}
                      <small>{left > 0 ? "They owe" : "You owe"}</small>
                    </strong>
                    <button
                      className="link"
                      onClick={() => pay(Math.sign(left), e.id)}
                    >
                      Settle
                    </button>
                  </div>
                );
              })}
          {all && history.length > limit && (
            <button className="link" onClick={() => setLimit(limit + 60)}>
              Show more
            </button>
          )}
          {!(all ? history : open).length && (
            <small className="personEmpty">
              {all ? "No transactions yet" : "No outstanding items"}
            </small>
          )}
        </div>
      </div>
    </section>
  );
}
