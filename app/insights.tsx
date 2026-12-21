import { useState } from "react";
import { TrendingUp, ChevronDown } from "lucide-react";
import { Entry } from "./ledger";
import { measure, Metric } from "./report";
import { trend } from "./trends";

export function Insights({
  entries,
  category,
  mode,
  period,
  anchor,
  from,
  to,
  today,
  fmt,
  open,
}: {
  entries: Entry[];
  category: string;
  mode: Metric;
  period: string;
  anchor: string;
  from: string;
  to: string;
  today: string;
  fmt: (n: number) => string;
  open: (e: Entry) => void;
}) {
  const [focus, setFocus] = useState(-1);
  const [weekly, setWeekly] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const data = trend(entries, mode, period, anchor, from, to, today);
  const { total, previous, largest } = data;
  const buckets = weekly ? data.weekdays : data.buckets;
  const max = Math.max(...buckets.map((b) => b.amount), 1);
  const selected = buckets[focus];
  const peak = buckets.find((b) => b.amount === max);
  const cards = [
    {
      title: "Daily average",
      value: fmt(data.average),
      note: data.active + " of " + data.elapsed + " days active",
    },
    {
      title: "Largest transaction",
      value: fmt(largest ? measure(largest, mode) : 0),
      note: largest?.title || "No entries",
    },
    {
      title: weekly ? "Top weekday" : "Peak period",
      value: fmt(peak?.amount || 0),
      note: peak?.label || "No entries",
    },
    {
      title: "Average transaction",
      value: fmt(total / Math.max(1, data.count)),
      note: data.count + (data.count === 1 ? " transaction" : " transactions"),
    },
  ];

  return (
    <section className="insights">
      <div className="card timeline">
        <div className="row">
          <h3>
            <TrendingUp /> {category || mode} trend
          </h3>
          <button
            className="switch"
            aria-pressed={weekly}
            onClick={() => {
              setWeekly(!weekly);
              setFocus(-1);
              setExpanded(false);
            }}
          >
            By weekday
          </button>
        </div>
        <div className="trendTotal">
          <strong>{fmt(total)}</strong>
          {previous > 0 && (
            <span className="change">
              {total > previous ? "+" : ""}
              {Math.round((100 * (total - previous)) / previous)}%
            </span>
          )}
        </div>
        {previous > 0 && (
          <small>
            Compared with {fmt(previous)} · {data.comparison}
          </small>
        )}
        {weekly && <small>Totals by weekday</small>}
        <div className="bars">
          {buckets.map((b, i) => (
            <button
              key={i}
              aria-pressed={focus === i}
              aria-label={b.label + " " + fmt(b.amount)}
              title={b.label + " · " + fmt(b.amount)}
              onClick={() => {
                setFocus(focus === i ? -1 : i);
                setExpanded(false);
              }}
            >
              <span
                style={{
                  height: b.amount
                    ? Math.max(4, (b.amount / max) * 100) + "%"
                    : "2px",
                }}
              />
            </button>
          ))}
        </div>
        {weekly ? (
          <div className="axis weekdays">
            {buckets.map((b) => (
              <small key={b.label}>{b.label}</small>
            ))}
          </div>
        ) : (
          <div className="row axis">
            <small>{buckets[0]?.label}</small>
            <small>{buckets.at(-1)?.label}</small>
          </div>
        )}
        {selected ? (
          <>
            <button
              className="point"
              aria-expanded={expanded}
              disabled={!selected.items.length}
              onClick={() => setExpanded(!expanded)}
            >
              {selected.label} · {fmt(selected.amount)} ·{" "}
              {selected.items.length}{" "}
              {selected.items.length === 1 ? "entry" : "entries"}{" "}
              <ChevronDown />
            </button>
            {expanded &&
              selected.items.map((e) => (
                <button className="line" key={e.id} onClick={() => open(e)}>
                  <div>
                    {e.title}
                    <small>{e.date.slice(0, 10)}</small>
                  </div>
                  {fmt(measure(e, mode))}
                </button>
              ))}
          </>
        ) : (
          <small className="chartHint">
            {total
              ? "Select a bar to view transactions"
              : "No matching transactions"}
          </small>
        )}
      </div>
      <div className="card highlights">
        <h3>Highlights</h3>
        <div
          className="facts"
          data-wide={cards.some(({ value }) => value.length > 13)}
        >
          {cards.map((card, i) => {
            const content = (
              <>
                <small>{card.title}</small>
                <strong>{card.value}</strong>
                <small>{card.note}</small>
              </>
            );
            if (i === 1 && largest)
              return (
                <button key={card.title} onClick={() => open(largest)}>
                  {content}
                </button>
              );
            if (i === 2 && peak)
              return (
                <button
                  key={card.title}
                  onClick={() => {
                    setFocus(buckets.indexOf(peak));
                    setExpanded(true);
                    document
                      .querySelector(".timeline")
                      ?.scrollIntoView({ block: "nearest" });
                  }}
                >
                  {content}
                </button>
              );
            return <div key={card.title}>{content}</div>;
          })}
        </div>
        <div className="row">
          <small>{category ? "Category net" : "Income less spending"}</small>
          <strong className={data.income < data.spend ? "red" : "green"}>
            {fmt(data.income - data.spend)}
          </strong>
        </div>
        <small>
          {fmt(data.income)} income · {fmt(data.spend)} spent
        </small>
      </div>
      {!category && data.drivers.length > 0 && (
        <div className="card drivers">
          <h3>Biggest changes in {mode.toLowerCase()}</h3>
          <small>Compared with {data.comparison}</small>
          <div>
            {data.drivers.map(([name, amount]) => (
              <div key={name}>
                <span>{name}</span>
                <strong
                  className={
                    (mode === "Income" ? amount > 0 : amount < 0)
                      ? "green"
                      : "red"
                  }
                >
                  {amount > 0 ? "+" : ""}
                  {fmt(amount)}
                </strong>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
