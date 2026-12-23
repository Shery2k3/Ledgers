import data from "./language.json" with { type: "json" };
import type { Book } from "../ledger.ts";

export const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[^\p{L}\p{N}']+/gu, " ")
    .trim();
export const contains = (s: string, phrase: string) =>
  (" " + s + " ").includes(" " + phrase + " ");
type Word = { group: string; key: string; hint: string; form: string };
type Branch = { children: Map<string, Branch>; words: Word[] };
const branch = (): Branch => ({ children: new Map(), words: [] });
const root = branch();
const vocabulary = new Map<string, string>();
for (const [group, key, hint, ...forms] of data.lexicon) {
  for (const raw of forms) {
    const form = normalize(raw);
    if (!form) continue;
    let node = root;
    for (const token of form.split(" ")) {
      if (!node.children.has(token)) node.children.set(token, branch());
      node = node.children.get(token)!;
    }
    node.words.push({ group, key, hint, form });
    if (
      (group === "merchant" ||
        group === "category" ||
        group === "direction" ||
        group === "repayment" ||
        group === "intent") &&
      form.length >= 3 &&
      form.length < 24
    )
      vocabulary.set(form, group);
  }
}
export function lookup(text: string) {
  const tokens = text.split(" "),
    hits: Word[] = [];
  for (let i = 0; i < tokens.length; i++) {
    let node: Branch | undefined = root;
    for (let j = i; j < tokens.length; j++) {
      node = node.children.get(tokens[j]);
      if (!node) break;
      hits.push(...node.words);
    }
  }
  return hits.sort((a, b) => b.form.length - a.form.length);
}
const phrases = new Map(
  data.patterns.map(([kind, phrase]) => [
    phrase.replaceAll("{person2}", "{person}").replaceAll("{to}", "{account}"),
    kind,
  ]),
);
export function matchPattern(text: string, slots: [string, string][]) {
  let s = " " + text + " ";
  for (const [phrase, slot] of slots.sort(
    (a, b) => b[0].length - a[0].length,
  )) {
    if (phrase) s = s.replace(" " + phrase + " ", " {" + slot + "} ");
  }
  return phrases.get(s.trim());
}

// Bounded optimal string alignment, including transposed neighboring letters.
export function distance(a: string, b: string, limit: number) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i),
    older = prev;
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        row[j - 1] + 1,
        prev[j] + 1,
        prev[j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        row[j] = Math.min(row[j], older[j - 2] + 1);
    }
    if (Math.min(...row) > limit) return limit + 1;
    older = prev;
    prev = row;
  }
  return prev[b.length];
}
export function suggestions(input: string, b: Book) {
  const last = input.match(/[\p{L}']+$/u)?.[0].toLowerCase();
  if (!last || last.length < 2 || last.length > 32) return [];
  const choices = new Map(vocabulary);
  for (const a of Object.keys(b.accounts)) choices.set(a, "Account");
  for (const p of Object.keys(b.people)) choices.set(p, "Person");
  const exact = [...choices.keys()].some((s) => normalize(s) === last);
  const limit = last.length >= 7 ? 2 : last.length >= 4 ? 1 : 0;
  const matches = [];
  for (const [label, type] of choices) {
    const word = normalize(label);
    if (word === last) continue;
    const prefix = word.startsWith(last);
    if (!prefix && (exact || !limit)) continue;
    const score = prefix ? 0 : distance(last, word, limit);
    if (score > limit) continue;
    const personal = type === "Person" || type === "Account";
    matches.push({
      label,
      type,
      score: score * 100 + (personal ? 0 : 30) + word.length,
      value: input.slice(0, -last.length) + label + " ",
    });
  }
  return matches.sort((a, b) => a.score - b.score).slice(0, 3);
}

export function historyFor(b: Book) {
  const groups = new Map<string, Book["entries"]>();
  for (let i = b.entries.length - 1; i >= 0; i--) {
    const e = b.entries[i];
    if (
      e.kind !== "Expense" ||
      e.source ||
      e.archive ||
      !e.spend ||
      !e.category ||
      e.title === e.category
    )
      continue;
    const key = normalize(e.title);
    if (key.length < 3 || /\d/.test(key)) continue;
    const rows = groups.get(key) ?? [];
    if (rows.length < 10) rows.push(e);
    groups.set(key, rows);
  }
  return [...groups]
    .filter(([, rows]) => rows.length >= 2)
    .sort(([a], [b]) => b.length - a.length)
    .map(([key, rows]) => {
      function common(field: "category" | "account") {
        return rows.find(
          (r) =>
            rows.filter((e) => e[field] === r[field]).length >=
            0.8 * rows.length,
        )?.[field];
      }
      return {
        key,
        title: rows[0].title,
        category: common("category"),
        account: common("account"),
      };
    })
    .filter((row) => row.category || row.account);
}
