import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CalendarClock,
  Plus,
  Pencil,
} from "lucide-react";
import { parse, type Entry, type Book } from "./ledger";
import { Badge } from "./categories";
import { useChoices } from "./preferences";
import { outlook, recurring, savings } from "./planning";

type ReportProps = {
  entries: Entry[];
  today: string;
  fmt: (n: number) => string;
};
const months = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const dateLabel = (iso: string) =>
  new Date(iso + "T12:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const rate = (r: number | null) =>
  r === null ? "—" : Number((100 * r).toFixed(1)) + "%";

export function Budgets({
  entries,
  today,
  fmt,
  book,
}: ReportProps & { book: Book }) {
  const { budgets, categories, update } = useChoices();
  const [edit, setEdit] = useState<string | true>("");
  const [error, setError] = useState("");
  const available = categories.filter((c) => !Object.hasOwn(budgets, c));
  const limits = categories.filter((c) => Object.hasOwn(budgets, c));
  const {
    spent,
    projection,
    elapsed,
    days,
    categories: actual,
  } = outlook(entries, today);
  const selected = edit === true ? available[0] : edit;
  const total = limits.reduce((n, c) => n + budgets[c], 0);
  const used = limits.reduce((n, c) => n + (actual.get(c) || 0), 0);
  const over = limits.filter((c) => (actual.get(c) || 0) > budgets[c]).length;
  function close() {
    setEdit("");
    setError("");
  }
  return (
    <div className="planning">
      <div className="card forecast">
        <small>
          {months[Number(today.slice(5, 7)) - 1]} {today.slice(0, 4)} · Day{" "}
          {elapsed} of {days}
        </small>
        <h3>Projected spending</h3>
        <strong>{fmt(projection)}</strong>
        <div className="pace">
          <div style={{ width: (100 * elapsed) / days + "%" }} />
        </div>
        <div className="row">
          <small>Spent so far</small>
          <strong>{fmt(spent)}</strong>
        </div>
        <div className="row">
          <small>Daily average</small>
          <strong>{fmt(spent / elapsed)}</strong>
        </div>
        <small>
          Estimate based on your daily average this month. Future entries are
          excluded.
        </small>
      </div>
      <section className="card limits">
        <div className="row">
          <h3>Monthly budgets</h3>
          {!edit && available.length > 0 && (
            <button className="link" onClick={() => setEdit(true)}>
              <Plus />
              Add budget
            </button>
          )}
        </div>
        <small>Limits repeat each month on this device.</small>
        {edit && selected && (
          <form
            className="limitEditor"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              try {
                const amount = parse(String(data.get("limit")));
                update({
                  budgets: {
                    ...budgets,
                    [String(data.get("category"))]: amount,
                  },
                });
                close();
              } catch {
                setError(
                  "Enter a positive amount with up to two decimal places.",
                );
              }
            }}
          >
            <label>
              Category
              <select name="category" defaultValue={selected}>
                {(edit === true ? available : [edit]).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Monthly limit (PKR)
              <input
                required
                inputMode="decimal"
                name="limit"
                defaultValue={budgets[selected] ? budgets[selected] / 100 : ""}
                placeholder="0.00"
              />
            </label>
            {error && (
              <small role="alert" className="red">
                {error}
              </small>
            )}
            <div className="row">
              <button type="button" onClick={close}>
                Cancel
              </button>
              <button className="primary">Save budget</button>
            </div>
            {edit !== true && (
              <button
                className="red"
                type="button"
                onClick={() => {
                  const next = { ...budgets };
                  delete next[edit];
                  update({ budgets: next });
                  close();
                }}
              >
                Remove budget
              </button>
            )}
          </form>
        )}
        {limits.length > 0 ? (
          <>
            <div className="budgetTotal">
              <small>Budgeted categories</small>
              <strong>
                {fmt(used)} of {fmt(total)}
              </strong>
              {over > 0 && <small className="red">{over} over budget</small>}
            </div>
            {limits.map((c) => {
              const amount = actual.get(c) || 0,
                limit = budgets[c],
                left = limit - amount;
              return (
                <button
                  key={c}
                  className="line budgetLine"
                  disabled={!!edit}
                  aria-label={"Edit budget for " + c}
                  onClick={() => setEdit(c)}
                >
                  <Badge book={book} category={c} />
                  <div>
                    <div className="row">
                      <span>{c}</span>
                      <strong>
                        {fmt(amount)} / {fmt(limit)}
                      </strong>
                    </div>
                    <div className="track">
                      <div
                        style={{
                          width: Math.min(100, (100 * amount) / limit) + "%",
                          background: left < 0 ? "#ffac98" : "var(--mint)",
                        }}
                      />
                    </div>
                    <small className={left < 0 ? "red" : ""}>
                      {fmt(Math.abs(left))} {left < 0 ? "over" : "left"}
                    </small>
                  </div>
                  <Pencil />
                </button>
              );
            })}
          </>
        ) : (
          !edit && (
            <div className="empty">
              <h3>Set your first limit</h3>
              <small>
                Pick a category to see how much you have left this month.
              </small>
            </div>
          )
        )}
      </section>
    </div>
  );
}

export function Recurring({
  entries,
  today,
  fmt,
  book,
  open,
}: ReportProps & { book: Book; open: (e: Entry) => void }) {
  const list = recurring(entries, today);
  const active = list.filter((r) => !r.overdue);
  return (
    <div className="planning">
      <div className="card forecast">
        <small>
          <CalendarClock /> Estimated monthly cost
        </small>
        <strong>{fmt(active.reduce((n, r) => n + r.monthly, 0))}</strong>
        <small>
          {active.length} upcoming · {list.length - active.length} past expected
          date
        </small>
        <small>
          Weekly and annual costs are averaged per month. Past dates are
          excluded.
        </small>
      </div>
      <div className="card repeats">
        <h3>Possible subscriptions & bills</h3>
        <small>
          Based on three or more similar charges with the same description and
          category. Dates are estimates.
        </small>
        {!list.length && (
          <div className="empty">
            <CalendarClock />
            <h3>No patterns yet</h3>
            <small>
              Use a consistent description like “Home internet” for repeat
              payments.
            </small>
          </div>
        )}
        {list.map(({ last, history, due, interval, overdue }) => (
          <details key={last.id}>
            <summary className="line">
              <Badge book={book} category={last.category} />
              <div>
                {last.title}
                <small>
                  {interval} · {history.length} charges
                </small>
              </div>
              <strong>
                {fmt(last.spend)}
                <small className={overdue ? "red" : ""}>
                  {overdue ? "Expected" : "Next"} {dateLabel(due)}
                </small>
              </strong>
              <ChevronRight />
            </summary>
            <div className="transactions">
              {history.map((e) => (
                <button className="line" key={e.id} onClick={() => open(e)}>
                  <div>
                    {dateLabel(e.date)}
                    <small>{e.account || e.kind}</small>
                  </div>
                  {fmt(e.spend)}
                </button>
              ))}
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}

export function Savings({ entries, today, fmt }: ReportProps) {
  const now = Number(today.slice(0, 4));
  const [year, setYear] = useState(now);
  const { current, previous } = savings(entries, year, today);
  const delta = current.saved - previous.saved;
  const comparable = previous.income > 0 || previous.spent > 0;
  return (
    <div className="planning savings">
      <div className="card forecast">
        <div className="row">
          <button
            aria-label="Previous year"
            disabled={year <= 1001}
            onClick={() => setYear(year - 1)}
          >
            <ChevronLeft />
          </button>
          <h3>{year}</h3>
          <button
            aria-label="Next year"
            disabled={year === now}
            onClick={() => setYear(year + 1)}
          >
            <ChevronRight />
          </button>
        </div>
        <small>Savings rate through {dateLabel(current.cutoff)}</small>
        <strong>{rate(current.rate)}</strong>
        <div className="row">
          <small>Income</small>
          <strong>{fmt(current.income)}</strong>
        </div>
        <div className="row">
          <small>Personal spending</small>
          <strong>{fmt(current.spent)}</strong>
        </div>
        <div className="row">
          <small>Saved</small>
          <strong className={current.saved < 0 ? "red" : "green"}>
            {fmt(current.saved)}
          </strong>
        </div>
        <small>
          {comparable
            ? (delta > 0 ? "+" : "") +
              fmt(delta) +
              " vs. the same period in " +
              (year - 1)
            : "No entries to compare from " + (year - 1)}
        </small>
        <small>
          Rate is income less personal spending, divided by income. A dash means
          no recorded income.
        </small>
      </div>
      <div className="card historyRates">
        <h3>Monthly savings</h3>
        <small>Compare rates with the same months last year.</small>
        <div className="rateRow">
          <small>Month</small>
          <small>Saved</small>
          <small>{year}</small>
          <small>{year - 1}</small>
        </div>
        {current.months.map((m, i) => {
          const prev = previous.months[i];
          return (
            <div key={i} className="rateRow">
              <span>{months[i]}</span>
              <strong>{m.spent || m.income ? fmt(m.saved) : "—"}</strong>
              <span
                className={
                  m.rate === null ? "muted" : m.rate < 0 ? "red" : "green"
                }
              >
                {rate(m.rate)}
              </span>
              <span className="muted">{rate(prev.rate)}</span>
            </div>
          );
        })}
        <div className="rateRow">
          <strong>{year === now ? "YTD" : "Year"}</strong>
          <strong>{fmt(current.saved)}</strong>
          <strong>{rate(current.rate)}</strong>
          <strong>{rate(previous.rate)}</strong>
        </div>
      </div>
    </div>
  );
}
