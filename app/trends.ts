import type { Entry } from "./ledger";
import { measure, type Metric } from "./report.ts";

const ms = 86400000;
const day = (s: string) => Date.parse(s.slice(0, 10) + "T00:00:00Z") / ms;
const iso = (n: number) => new Date(n * ms).toISOString().slice(0, 10);
function short(n: number) {
  return new Date(n * ms).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}
export function trend(
  entries: Entry[],
  mode: Metric,
  period: string,
  anchor: string,
  from: string,
  to: string,
  today: string,
) {
  const year = period === "Year",
    all = period === "All time",
    custom = period === "Custom";
  const start = year ? anchor.slice(0, 4) + "-01-01" : anchor + "-01";
  const end = new Date(start + "T00:00Z");
  end.setUTCMonth(end.getUTCMonth() + (year ? 12 : 1));
  const dates = entries.map((e) => e.date.slice(0, 10)).sort();
  const first = day(all ? dates[0] || today : custom ? from : start);
  const last = all
    ? day(dates.at(-1) || today)
    : custom
      ? day(to)
      : day(end.toISOString()) - 1;
  const span = last - first + 1;
  const elapsed =
    first <= day(today) && day(today) <= last ? day(today) - first + 1 : span;
  const calendar = span > 62;
  const month = (n: number) => {
    const d = new Date(n * ms);
    return d.getUTCFullYear() * 12 + d.getUTCMonth();
  };
  const steps = calendar ? month(last) - month(first) + 1 : span;
  const stride = Math.ceil(steps / 31);
  const buckets = Array.from({ length: Math.ceil(steps / stride) }, (_, i) => {
    const begin = calendar
      ? Math.max(
          first,
          Date.UTC(1970, month(first) - 1970 * 12 + i * stride, 1) / ms,
        )
      : first + i * stride;
    const finish = Math.min(
      last,
      calendar
        ? Date.UTC(1970, month(first) - 1970 * 12 + (i + 1) * stride, 1) / ms -
            1
        : begin + stride - 1,
    );
    const label =
      calendar && stride === 1
        ? new Date(begin * ms).toLocaleDateString("en-GB", {
            month: "short",
            year: "numeric",
            timeZone: "UTC",
          })
        : short(begin) + (begin === finish ? "" : " – " + short(finish));
    return { label, amount: 0, items: [] as Entry[] };
  });
  let income = 0,
    spend = 0,
    previous = 0,
    total = 0,
    count = 0,
    largest: Entry | undefined;
  const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
    (label) => ({ label, amount: 0, items: [] as Entry[] }),
  );
  const changes = new Map<string, number>();
  const days = new Set<number>();
  for (const e of entries) {
    const n = day(e.date),
      value = measure(e, mode);
    const key = e.category || "Other";
    if (n < first) {
      if (n >= first - elapsed && value) {
        previous += value;
        changes.set(key, (changes.get(key) || 0) - value);
      }
      continue;
    }
    if (n > last) continue;
    income += measure(e, "Income");
    spend += measure(e, "My spending");
    if (!value) continue;
    changes.set(key, (changes.get(key) || 0) + value);
    const weekday = weekdays[(new Date(n * ms).getUTCDay() + 6) % 7];
    weekday.amount += value;
    weekday.items.push(e);
    const index = calendar ? month(n) - month(first) : n - first;
    const bucket = buckets[Math.floor(index / stride)];
    bucket.amount += value;
    bucket.items.push(e);
    if (!largest || value > measure(largest, mode)) largest = e;
    total += value;
    days.add(n);
    count++;
  }
  return {
    total,
    income,
    spend,
    count,
    largest,
    active: days.size,
    average: total / elapsed,
    elapsed,
    buckets,
    weekdays,
    drivers:
      previous && !all
        ? [...changes]
            .filter(([, amount]) => amount)
            .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
            .slice(0, 3)
        : [],
    previous: all ? 0 : previous,
    comparison: iso(first - elapsed) + " to " + iso(first - 1),
  };
}
