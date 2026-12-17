import test from "node:test";
import assert from "node:assert/strict";
import { trend } from "../app/trends.ts";

test("weekday totals and biggest changes use the same personal shares as the trend", () => {
  const entries = [
    { date: "2026-11-30", category: "Tea", spend: 300 },
    { date: "2026-11-29", category: "Fuel", spend: 600 },
    { date: "2026-12-01", category: "Tea", spend: 100 },
    { date: "2026-12-06", category: "Food", spend: 1300 },
    { date: "2026-12-08", category: "Tea", spend: 100 },
    { date: "2026-12-08", category: "Tea", spend: 700, archive: true },
  ];
  const run = (period) =>
    trend(entries, "My spending", period, "2026-12", "", "", "2026-12-08");
  const { weekdays, drivers, previous, total } = run("Month");
  assert.equal(previous, 900);
  assert.equal(weekdays[1].label, "Tue");
  assert.deepEqual(weekdays[1].items, [entries[2], entries[4]]);
  assert.equal(weekdays[6].amount, 1300);
  assert.equal(
    weekdays.reduce((sum, d) => sum + d.amount, 0),
    total,
  );
  assert.deepEqual(drivers, [
    ["Food", 1300],
    ["Fuel", -600],
    ["Tea", -100],
  ]);
  assert.deepEqual(run("All time").drivers, []);
});
