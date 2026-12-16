import test from "node:test";
import assert from "node:assert/strict";
import { initial, convert, entry, bill, settle } from "../app/ledger.ts";
import { unpack, pack, validate } from "../app/backup.ts";
test("legacy JSON preserves an archive, partial repayments and styles", async () => {
  const b = {
    ...initial,
    people: { A: true },
    styles: { Food: { icon: "Food", color: "#ffad69" } },
    entries: [
      convert(
        ["Oct 02, 2026 2:55 AM", "(-) Expense", "100", "Food", "Debt A", ""],
        true,
      ),
      bill(
        { ...entry("Shared", "Lunch"), account: "Card" },
        { Me: 100, A: 200 },
        "Me",
      ),
    ],
  };
  b.entries.push(settle(b, "A", 120, "Card", [b.entries[1].id]));
  assert.deepEqual(await unpack(JSON.stringify(b), ""), b);
  assert.deepEqual(await unpack(await pack(b, "test"), "test"), b);
  assert.throws(() => validate({ ...b, entries: b.entries.slice(2) }));
  assert.throws(() =>
    validate({ ...b, entries: [...b.entries, b.entries[0]] }),
  );
  await assert.rejects(unpack('{"entries":[]}', ""));
});
