import { useState, useRef, useEffect } from "react";
import {
  CalendarDays,
  Clock3,
  ChevronLeft,
  ChevronRight,
  Check,
} from "lucide-react";
import { stamp } from "./ledger";

const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (date: Date) =>
  [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-");
const label = (date: Date) =>
  date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export function When({
  value,
  change,
}: {
  value: string;
  change: (s: string) => void;
}) {
  const [day, time] = value.split("T");
  const [hour, minute] = time.split(":").map(Number);
  const [panel, setPanel] = useState<"date" | "time" | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (panel) root.current?.scrollIntoView({ block: "nearest" });
  }, [panel]);
  const [month, setMonth] = useState(day.slice(0, 7));
  const current = new Date(month + "-01T12:00");
  const year = current.getFullYear(),
    index = current.getMonth();
  const today = new Date(),
    yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const display =
    day === dayKey(today)
      ? "Today"
      : day === dayKey(yesterday)
        ? "Yesterday"
        : label(new Date(day + "T12:00"));
  const period = hour >= 12 ? "PM" : "AM";
  function select(date: Date) {
    change(dayKey(date) + "T" + time);
    setPanel(null);
  }
  function move(n: number) {
    current.setMonth(index + n);
    setMonth(dayKey(current).slice(0, 7));
  }
  function update(h: number, m: number) {
    change(day + "T" + pad(h) + ":" + pad(m));
  }
  return (
    <div className="when" ref={root}>
      <div className="whenLabel">Date and time</div>
      <div className="whenButtons">
        <button
          type="button"
          aria-expanded={panel === "date"}
          onClick={() => {
            setMonth(day.slice(0, 7));
            setPanel(panel === "date" ? null : "date");
          }}
        >
          <CalendarDays />
          {display}
        </button>
        <button
          type="button"
          aria-expanded={panel === "time"}
          onClick={() => setPanel(panel === "time" ? null : "time")}
        >
          <Clock3 />
          {hour % 12 || 12}:{pad(minute)} {period}
        </button>
      </div>
      {panel === "date" && (
        <section className="datePanel">
          <div className="shortcuts">
            {[today, yesterday].map((d, i) => (
              <button key={i} type="button" onClick={() => select(d)}>
                {i ? "Yesterday" : "Today"}
              </button>
            ))}
          </div>
          <div className="row monthNav">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => move(-1)}
            >
              <ChevronLeft />
            </button>
            <select
              aria-label="Month"
              value={index}
              onChange={(e) => move(+e.target.value - index)}
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={i}>
                  {new Date(2026, i, 1).toLocaleString("en-GB", {
                    month: "long",
                  })}
                </option>
              ))}
            </select>
            <select
              aria-label="Year"
              value={year}
              onChange={(e) => move((+e.target.value - year) * 12)}
            >
              {Array.from(
                { length: 101 },
                (_, i) => today.getFullYear() + 10 - i,
              )
                .concat(year)
                .filter((v, i, a) => a.indexOf(v) === i)
                .map((y) => (
                  <option key={y}>{y}</option>
                ))}
            </select>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => move(1)}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="days">
            {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
              <span key={d}>{d}</span>
            ))}
            {Array.from(
              { length: new Date(year, index + 1, 0).getDate() },
              (_, i) => {
                const date = new Date(year, index, i + 1, 12);
                return (
                  <button
                    key={i}
                    type="button"
                    style={
                      i === 0
                        ? { gridColumnStart: 1 + ((current.getDay() + 6) % 7) }
                        : undefined
                    }
                    aria-label={label(date)}
                    aria-current={
                      dayKey(date) === dayKey(today) ? "date" : undefined
                    }
                    aria-pressed={dayKey(date) === day}
                    onClick={() => select(date)}
                  >
                    {i + 1}
                  </button>
                );
              },
            )}
          </div>
        </section>
      )}
      {panel === "time" && (
        <section className="datePanel">
          <div className="clockInputs">
            <label>
              Hour
              <select
                value={hour % 12 || 12}
                onChange={(e) =>
                  update(
                    (+e.target.value % 12) + (period === "PM" ? 12 : 0),
                    minute,
                  )
                }
              >
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i}>{i + 1}</option>
                ))}
              </select>
            </label>
            <label>
              Minute
              <select
                value={pad(minute)}
                onChange={(e) => update(hour, +e.target.value)}
              >
                {Array.from({ length: 60 }, (_, i) => (
                  <option key={i}>{pad(i)}</option>
                ))}
              </select>
            </label>
            <div className="meridiem">
              {["AM", "PM"].map((p) => (
                <button
                  type="button"
                  key={p}
                  aria-pressed={p === period}
                  onClick={() =>
                    update((hour % 12) + (p === "PM" ? 12 : 0), minute)
                  }
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
          <div className="shortcuts">
            <button
              type="button"
              onClick={() => {
                change(day + "T" + stamp().slice(11));
                setPanel(null);
              }}
            >
              Current time
            </button>
            <button
              className="active"
              type="button"
              onClick={() => setPanel(null)}
            >
              <Check />
              Done
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
