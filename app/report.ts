import type { Entry } from "./ledger.ts";
export const metrics = ["My spending", "Total paid", "Income"] as const;
export type Metric = (typeof metrics)[number];
export function measure(e: Entry, metric: Metric) {
  if (e.archive) return 0;
  if (metric === "Income") return e.income;
  if (metric === "My spending") return e.spend;
  if (e.kind === "Transfer") return e.spend || 0;
  if (e.source) return e.spend;
  return e.kind === "Shared" || e.kind === "Expense" ? Math.max(0, -e.cash) : 0;
}
export function report(
  entries: Entry[],
  metric: Metric,
  start: string,
  end: string,
) {
  const groups = new Map<
    string,
    { category: string; amount: number; items: Entry[] }
  >();
  let projectIncome = 0,
    inflows = 0,
    outflows = 0,
    adjustments = 0,
    opening = 0;
  let total = 0,
    count = 0;
  for (const e of entries) {
    const date = e.date.slice(0, 10),
      amount = measure(e, metric);
    if (date < start || date > end) continue;
    if (e.kind === "Transfer") outflows += e.spend || 0;
    else if (e.cash) {
      inflows += Math.max(0, e.cash);
      outflows += Math.max(0, -e.cash);
    }
    const categoryName = (e.category || "").trim().toLowerCase();
    if (categoryName === "opening balance") {
      opening += e.cash || 0;
      continue;
    }
    if (categoryName === "balance adjustment") {
      adjustments += e.cash || 0;
      continue;
    }
    if (categoryName === "project income" && metric === "Income") {
      projectIncome += amount;
      continue;
    }
    if (!amount) continue;
    const category = e.category || "Other";
    const group = groups.get(category) ?? { category, amount: 0, items: [] };
    group.amount += amount;
    group.items.push(e);
    groups.set(category, group);
    total += amount;
    count++;
  }
  return {
    projectIncome,
    inflows,
    outflows,
    adjustments,
    opening,
    total,
    count,
    groups: [...groups.values()].sort((a, b) => b.amount - a.amount),
  };
}
