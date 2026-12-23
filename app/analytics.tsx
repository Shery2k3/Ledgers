import { useState } from "react";
import { ChevronLeft, ChevronRight, ChevronDown, ChartPie } from "lucide-react";
import { Book, Entry, stamp } from "./ledger";
import { metrics, Metric, measure, report } from "./report";
import { appearance, Badge } from "./categories";
import { Choice } from "./forms";
import { Budgets, Recurring, Savings } from "./planningViews";
import { Insights } from "./insights";
export function Analytics({
  book,
  entries,
  fmt,
  open,
}: {
  book: Book;
  entries: Entry[];
  fmt: (n: number) => string;
  open: (e: Entry) => void;
}) {
  const [view, setView] = useState("Trends");
  const today = stamp().slice(0, 10);
  const [mode, setMode] = useState<Metric>("My spending");
  const [period, setPeriod] = useState("Month");
  const [anchor, setAnchor] = useState(today.slice(0, 7));
  const [from, setFrom] = useState(anchor + "-01"),
    [to, setTo] = useState(today);
  const [selection, select] = useState("");
  const [trendCategory, setTrendCategory] = useState("");
  const year = period === "Year",
    custom = period === "Custom",
    all = period === "All time";
  const prefix = year ? anchor.slice(0, 4) : anchor;
  const invalid =
    custom &&
    (!from || !to || from > to || from.length !== 10 || to.length !== 10);
  const {
    total,
    count,
    groups,
    projectIncome,
    inflows,
    outflows,
    adjustments,
    opening,
  } = report(
    entries,
    mode,
    all ? "" : custom ? from : prefix,
    all ? "9999-12-31" : custom ? to : prefix + "-99",
  );
  const selected = groups.find((g) => g.category === selection);
  const date = new Date(anchor + "-01T12:00");
  function step(n: number) {
    date.setMonth(date.getMonth() + n * (year ? 12 : 1));
    setAnchor(
      [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0")].join(
        "-",
      ),
    );
  }
  let offset = 0;
  const stops = groups.map((g) => {
    const start = offset;
    offset += (100 * g.amount) / total;
    return (
      appearance(book, g.category).color + " " + start + "% " + offset + "%"
    );
  });
  const percent = (n: number) =>
    n / total < 0.001 ? "<0.1%" : Number(((100 * n) / total).toFixed(1)) + "%";
  return (
    <>
      <div className="reportTabs">
        <Choice
          items={["Trends", "Budgets", "Recurring", "Savings"]}
          value={view}
          set={setView}
        />
      </div>
      {view === "Budgets" ? (
        <Budgets {...{ book, entries, today, fmt }} />
      ) : view === "Recurring" ? (
        <Recurring {...{ book, entries, today, fmt, open }} />
      ) : view === "Savings" ? (
        <Savings {...{ entries, today, fmt }} />
      ) : (
        <div className="reports">
          <div className="row filters">
            <Choice
              items={["Month", "Year", "All time", "Custom"]}
              value={period}
              set={setPeriod}
            />
            {custom ? (
              <div className="row">
                <label>
                  From
                  <input
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                </label>
                <label>
                  To
                  <input
                    type="date"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </label>
              </div>
            ) : (
              !all && (
                <div className="row">
                  <button aria-label="Previous period" onClick={() => step(-1)}>
                    <ChevronLeft />
                  </button>
                  <strong>
                    {year
                      ? prefix
                      : date.toLocaleString("en-GB", {
                          month: "long",
                          year: "numeric",
                        })}
                  </strong>
                  <button aria-label="Next period" onClick={() => step(1)}>
                    <ChevronRight />
                  </button>
                </div>
              )
            )}
          </div>
          {invalid ? (
            <p>Choose a valid start and end date.</p>
          ) : (
            <>
              <div className="metricSwitch">
                <Choice
                  items={[...metrics]}
                  value={mode}
                  set={(v) => {
                    setMode(v as Metric);
                    setTrendCategory("");
                    select("");
                  }}
                />
              </div>
              <label className="row trendFilter">
                Trend category
                <select
                  value={trendCategory}
                  onChange={(e) => setTrendCategory(e.target.value)}
                >
                  <option value="">All categories</option>
                  {book.categories
                    .filter((c) =>
                      entries.some(
                        (e) => e.category === c && measure(e, mode) > 0,
                      ),
                    )
                    .map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                </select>
              </label>
              <Insights
                key={[mode, period, anchor, from, to, trendCategory].join("/")}
                entries={
                  trendCategory
                    ? entries.filter((e) => e.category === trendCategory)
                    : entries
                }
                category={trendCategory}
                {...{ mode, period, anchor, from, to, today, fmt, open }}
              />
              {trendCategory && <h3 className="scopeTitle">All categories</h3>}
              <section className="grid">
                <div className="card summary">
                  <div
                    className="ring"
                    style={{
                      background: total
                        ? "conic-gradient(" + stops.join(",") + ")"
                        : "#303438",
                    }}
                  >
                    <div>
                      <small>
                        {selected?.category ||
                          (projectIncome ? "Other income" : mode)}
                      </small>
                      <strong>{fmt(selected?.amount ?? total)}</strong>
                      <small>
                        {selected
                          ? percent(selected.amount) + " of " + fmt(total)
                          : count + " transaction" + (count === 1 ? "" : "s")}
                      </small>
                    </div>
                  </div>
                  <small>
                    {mode === "Income"
                      ? "Income excludes repayments and transfers."
                      : mode === "Total paid"
                        ? "Full purchases you paid for, including friends’ shares. Archived advances are excluded."
                        : "Only your share, including purchases a friend paid for."}
                  </small>
                  {!!projectIncome && (
                    <div className="stack totals">
                      <div className="row">
                        Project income<strong>{fmt(projectIncome)}</strong>
                      </div>
                      <div className="row">
                        Total income
                        <strong>{fmt(total + projectIncome)}</strong>
                      </div>
                      <small>
                        Project earnings are separate from the category
                        percentages.
                      </small>
                    </div>
                  )}
                  {!!(inflows || outflows) && (
                    <details className="totals">
                      <summary>Cash flow · {fmt(inflows - outflows)}</summary>
                      <div className="stack">
                        <div className="row">
                          All inflows<strong>{fmt(inflows)}</strong>
                        </div>
                        <div className="row">
                          All outflows<strong>{fmt(outflows)}</strong>
                        </div>
                        {!!opening && (
                          <div className="row">
                            Opening balance included
                            <strong>{fmt(opening)}</strong>
                          </div>
                        )}
                        {!!adjustments && (
                          <div className="row">
                            Net adjustments included
                            <strong>{fmt(adjustments)}</strong>
                          </div>
                        )}
                        <small>
                          Includes recorded bank movements and debt payments.
                          Transfer fees count as outflows. Money moved between accounts and history-only imports are excluded.
                        </small>
                      </div>
                    </details>
                  )}
                </div>
                <div className="card breakdown">
                  <div className="row">
                    <h3>By category</h3>
                    <strong>{fmt(total)}</strong>
                  </div>
                  {!total && (
                    <div className="empty">
                      <ChartPie />
                      <h3>
                        {projectIncome
                          ? "All income is from projects"
                          : mode === "Income"
                            ? "No income in this period"
                            : "No spending in this period"}
                      </h3>
                      <button
                        onClick={() => {
                          setPeriod("All time");
                          setMode("My spending");
                          setTrendCategory("");
                          select("");
                        }}
                      >
                        View all spending
                      </button>
                    </div>
                  )}
                  {groups.map((g) => {
                    const expanded = g === selected;
                    return (
                      <section key={g.category}>
                        <button
                          className="line"
                          aria-expanded={expanded}
                          onClick={() => select(expanded ? "" : g.category)}
                        >
                          <Badge book={book} category={g.category} />
                          <div>
                            <span className="categoryName">
                              {g.category}
                              {expanded ? <ChevronDown /> : <ChevronRight />}
                            </span>
                            <div className="track">
                              <div
                                style={{
                                  width: (g.amount / total) * 100 + "%",
                                  background: appearance(book, g.category)
                                    .color,
                                }}
                              />
                            </div>
                          </div>
                          <strong>
                            {fmt(g.amount)}
                            <small>{percent(g.amount)}</small>
                          </strong>
                        </button>
                        {expanded && (
                          <div className="transactions">
                            <small>
                              {g.items.length} transaction
                              {g.items.length === 1 ? "" : "s"} · Average{" "}
                              {fmt(g.amount / g.items.length)}
                            </small>
                            {g.items.map((e) => (
                              <button
                                className="line"
                                key={e.id}
                                onClick={() => open(e)}
                              >
                                <div>
                                  {e.title}
                                  <small>
                                    {e.date.slice(0, 10)} · {e.kind}
                                  </small>
                                </div>
                                <strong>{fmt(measure(e, mode))}</strong>
                              </button>
                            ))}
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </div>
      )}
    </>
  );
}
