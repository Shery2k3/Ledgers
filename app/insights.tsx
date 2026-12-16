import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  ChevronDown,
} from "lucide-react";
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
  const [slide, setSlide] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const data = trend(entries, mode, period, anchor, from, to, today);
  const { buckets, total, previous, largest } = data;
  const max = Math.max(...buckets.map((b) => b.amount), 1);
  const selected = buckets[focus];
  const peak = buckets.find((b) => b.amount === max);
  const cards = [
    {
      title: "Daily average",
      value: fmt(data.average),
      note: data.active + " active days over " + data.elapsed + " days",
    },
    {
      title: "Largest transaction",
      value: fmt(largest ? measure(largest, mode) : 0),
      note: largest?.title || "No entries",
    },
    {
      title: "Peak period",
      value: fmt(peak?.amount || 0),
      note: peak?.label || "No entries",
    },
    {
      title: "Average transaction",
      value: fmt(total / Math.max(1, data.count)),
      note: data.count + " transactions",
    },
  ];
  const card = cards[slide];
  return (
    <section className="insights">
      <div className="card timeline">
        <div className="row">
          <h3>
            <TrendingUp /> {category || mode} trend
          </h3>
          <small>
            {buckets.length === 12 && period === "Year"
              ? "Monthly"
              : data.elapsed + " days"}
          </small>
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
        <div className="row axis">
          <small>{buckets[0]?.label}</small>
          <small>{buckets.at(-1)?.label}</small>
        </div>
        {selected ? (
          <>
            <button
              className="point"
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
                  <div>{e.title}</div>
                  {fmt(measure(e, mode))}
                </button>
              ))}
          </>
        ) : (
          <small className="chartHint">
            Tap a bar to see the entries behind it.
          </small>
        )}
      </div>
      <div className="card highlights">
        <div className="row">
          <h3>Highlights</h3>
          <div className="row">
            {[-1, 1].map((n) => (
              <button
                key={n}
                aria-label={n === 1 ? "Next highlight" : "Previous highlight"}
                onClick={() =>
                  setSlide((slide + n + cards.length) % cards.length)
                }
              >
                {n === 1 ? <ChevronRight /> : <ChevronLeft />}
              </button>
            ))}
          </div>
        </div>
        <button
          className="feature"
          key={slide}
          onClick={() => {
            if (slide === 1 && largest) open(largest);
            else if (slide === 2 && peak) {
              setFocus(buckets.indexOf(peak));
              setExpanded(true);
            } else setSlide((slide + 1) % cards.length);
          }}
        >
          <small>{card.title}</small>
          <strong>{card.value}</strong>
          <small>{card.note}</small>
          <div className="dots">
            {cards.map((c, i) => (
              <span key={c.title} className={i === slide ? "lit" : ""} />
            ))}
          </div>
        </button>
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
    </section>
  );
}
