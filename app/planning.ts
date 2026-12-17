import type { Entry } from "./ledger";
import { measure } from "./report.ts";

const dayMs = 86400000;
const dateOf = (e: Entry) => e.date.slice(0, 10);
const day = (e: Entry) => Date.parse(dateOf(e) + "T00:00Z") / dayMs;
const pad = (n: number) => String(n).padStart(2, "0");
function monthDays(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}
function totals(entries: Entry[]) {
  let income = 0,
    spent = 0;
  const categories = new Map<string, number>();
  for (const e of entries) {
    const amount = measure(e, "My spending");
    income += measure(e, "Income");
    spent += amount;
    if (amount)
      categories.set(e.category, (categories.get(e.category) || 0) + amount);
  }
  const saved = income - spent;
  return {
    income,
    spent,
    saved,
    rate: income ? saved / income : null,
    categories,
  };
}

export function outlook(entries: Entry[], today: string) {
  const [year, month, elapsed] = today.split("-").map(Number);
  const days = monthDays(year, month);
  const current = totals(
    entries.filter(
      (e) => e.date.startsWith(today.slice(0, 7)) && dateOf(e) <= today,
    ),
  );
  return {
    ...current,
    days,
    elapsed,
    projection: Math.round((current.spent * days) / elapsed),
  };
}

export function savings(entries: Entry[], year: number, today: string) {
  const [thisYear, thisMonth, thisDay] = today.split("-").map(Number);
  const count = year === thisYear ? thisMonth : 12;
  function history(y: number) {
    const cutoff =
      y +
      "-" +
      pad(count) +
      "-" +
      pad(Math.min(monthDays(y, count), year === thisYear ? thisDay : 31));
    const rows = entries.filter(
      (e) => e.date.startsWith(y + "-") && dateOf(e) <= cutoff,
    );
    return {
      ...totals(rows),
      cutoff,
      months: Array.from({ length: count }, (_, i) =>
        totals(rows.filter((e) => e.date.slice(5, 7) === pad(i + 1))),
      ),
    };
  }
  return { current: history(year), previous: history(year - 1) };
}

function nextDate(last: Entry, interval: string, usualDay: number) {
  const d = new Date(day(last) * dayMs);
  if (interval === "Weekly") d.setUTCDate(d.getUTCDate() + 7);
  else {
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + (interval === "Monthly" ? 1 : 12));
    d.setUTCDate(
      Math.min(usualDay, monthDays(d.getUTCFullYear(), d.getUTCMonth() + 1)),
    );
  }
  return d.toISOString().slice(0, 10);
}
export function recurring(entries: Entry[], today: string) {
  const groups = new Map<string, Entry[]>();
  for (const e of entries) {
    const title = e.title.trim().toLowerCase().replace(/\s+/g, " ");
    if (
      !measure(e, "My spending") ||
      dateOf(e) > today ||
      !title ||
      title === e.category.trim().toLowerCase() ||
      title === e.kind.toLowerCase()
    )
      continue;
    const key = JSON.stringify([title, e.category]);
    const list = groups.get(key) || [];
    list.push(e);
    groups.set(key, list);
  }
  const matches = [];
  for (const items of groups.values()) {
    if (items.length < 3) continue;
    items.sort((a, b) => day(b) - day(a));
    const last = items[0];
    const gap = day(last) - day(items[1]);
    const interval =
      gap >= 6 && gap <= 8
        ? "Weekly"
        : gap >= 26 && gap <= 35
          ? "Monthly"
          : gap >= 360 && gap <= 370
            ? "Annual"
            : "";
    if (!interval) continue;
    let count = 1;
    for (; count < items.length; count++) {
      const diff = day(items[count - 1]) - day(items[count]);
      const same =
        interval === "Weekly"
          ? diff >= 6 && diff <= 8
          : interval === "Monthly"
            ? diff >= 26 && diff <= 35
            : diff >= 360 && diff <= 370;
      if (!same || Math.abs(items[count].spend - last.spend) > last.spend * 0.1)
        break;
    }
    if (count < 3) continue;
    const history = items.slice(0, count);
    const due = nextDate(
      last,
      interval,
      Math.max(...history.map((e) => Number(e.date.slice(8, 10)))),
    );
    const monthly = Math.round(
      last.spend *
        (interval === "Weekly" ? 52 / 12 : interval === "Monthly" ? 1 : 1 / 12),
    );
    matches.push({
      last,
      interval,
      monthly,
      due,
      history,
      overdue: due < today,
    });
  }
  return matches.sort(
    (a, b) =>
      Number(a.overdue) - Number(b.overdue) || a.due.localeCompare(b.due),
  );
}
