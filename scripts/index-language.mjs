import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const read = (name) =>
  readFileSync(
    new URL("../Ledgers_PKR/" + name, import.meta.url),
    "utf8",
  ).trim();
const manifest = JSON.parse(read("manifest.json"));
const ids = new Set();
function records(file) {
  const rows = read(file)
    .split(/\r?\n/)
    .map((line) => JSON.parse(line));
  assert.equal(rows.length, manifest.files[file]);
  for (const r of rows) {
    assert.ok(
      r.id && !ids.has(r.id) && ["en", "ur-Latn", "mixed"].includes(r.lang),
    );
    ids.add(r.id);
  }
  return rows;
}
const lexicon = records("lexicon.jsonl").map((r) => {
  assert.ok(r.forms.every((s) => typeof s === "string" && s.trim()));
  return [
    r.class,
    r.canonical,
    r.hint || "",
    ...r.forms.map((s) => s.toLowerCase()),
  ];
});
const patterns = records("patterns.jsonl").map((r) => {
  const slots = [...r.pattern.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(slots)].sort(), [...r.requires].sort());
  return [r.intent || "unknown", r.pattern.toLowerCase()];
});
const families = new Set(),
  sentences = new Set();
for (const file of ["dev.jsonl", "blind.jsonl"])
  for (const r of records(file)) {
    const key = r.text.trim().toLowerCase().replace(/\s+/g, " ");
    assert.ok(
      key &&
        !sentences.has(key) &&
        ["draft", "clarify", "ignore", "unsupported"].includes(r.status),
    );
    assert.ok(
      r.amountPaisa === null ||
        (Number.isSafeInteger(r.amountPaisa) && r.amountPaisa > 0),
    );
    sentences.add(key);
    if (file === "dev.jsonl") families.add(r.family);
    else assert.ok(!families.has(r.family));
  }
const data = JSON.stringify({ lexicon, patterns }) + "\n";
const url = new URL("../app/quick/language.json", import.meta.url);
if (process.argv.includes("--check"))
  assert.equal(readFileSync(url, "utf8").replace(/\r\n/g, "\n"), data);
else {
  mkdirSync(new URL(".", url), { recursive: true });
  writeFileSync(url, data);
}
console.log(
  ids.size,
  "records checked,",
  Buffer.byteLength(data),
  "bytes of language assets",
);
