import { parse } from "../ledger.ts";
import data from "./language.json" with { type: "json" };
import { normalize, contains } from "./language.ts";

const values: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
  twenty_five: 25,
  thirty: 30,
  thirty_five: 35,
  forty: 40,
  forty_five: 45,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  one_and_half: 1.5,
  two_and_half: 2.5,
  half: 0.5,
  quarter: 0.25,
  hundred: 100,
  one_fifty: 150,
  two_hundred: 200,
  two_fifty: 250,
  three_hundred: 300,
  four_hundred: 400,
  five_hundred: 500,
  six_hundred: 600,
  seven_hundred: 700,
  eight_hundred: 800,
  nine_hundred: 900,
  thousand: 1000,
  fifteen_hundred: 1500,
  two_thousand: 2000,
  twenty_five_hundred: 2500,
  five_thousand: 5000,
  ten_thousand: 10000,
  hundred_thousand: 100000,
  lakh: 100000,
  crore: 10000000,
  million: 1000000,
};
const wordValues = new Map<string, number>(),
  units = new Map<string, number>();
for (const [group, key, , ...forms] of data.lexicon) {
  if (group === "number" && values[key]) {
    wordValues.set(key.replaceAll("_", " "), values[key]);
    for (const f of forms) wordValues.set(f, values[key]);
  }
  if (group === "multiplier")
    for (const f of forms) units.set(f.split(" ")[0], values[key]);
}
for (const [word, value] of wordValues)
  if (value < 100)
    for (const [unit, m] of units)
      if (unit.length > 1) wordValues.set(word + " " + unit, value * m);
wordValues.set("sau", 100);
const words = [...wordValues.keys()]
  .filter((s) => wordValues.get(s)! >= 100)
  .sort((a, b) => b.length - a.length);
const shortNumbers = [...wordValues.keys()].filter(
  (word) => wordValues.get(word)! < 100,
);
const suffix = new RegExp("^\\s*(" + [...units.keys()].join("|") + ")\\b", "i");
export function extractAmount(input: string) {
  const text = input
    .toLowerCase()
    .replace(/\b(?:rs\.?|pkr)\s*(?=\d)/g, " ")
    .replace(/\b2 days ago\b/g, "two days ago");
  const amounts: { paisa: number; raw: string }[] = [];
  const invalid = {
    error: "Enter one exact PKR amount, for example 1,250.50.",
  };
  if (
    /[-+\u2212]\s*\d|(?:^|[^\d])\.\d|\d[+*/%]|[\u00bc-\u00be\u2150-\u215e]|\b(?:about|roughly|maybe|around|approximately|taqreeban|lagbhag|andaazan|paisa|paisay|pennies)\b/.test(
      text,
    )
  )
    return invalid;
  if (/\d\s*paise\b/.test(text) && !/\bpaise (?:maine|de|diye)\b/.test(text))
    return invalid;
  const numbers = [...text.matchAll(/\d+(?:[.,]\d+)*/g)];
  let residue = text;
  for (const m of numbers) {
    const raw = m[0],
      after = text.slice(m.index + raw.length);
    if (
      /^\s*(?:burgers?|rolls?|samosa[yse]*|cups?|tickets?|items?|bottles?|plates?|people|friends|adad)\b/.test(
        after,
      ) &&
      /^\d{1,2}$/.test(raw)
    )
      continue;
    if (
      !/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(
        raw,
      )
    )
      return invalid;
    const scale = /^\s*k[\s-]*electric\b/.test(after)
      ? null
      : after.match(suffix);
    if (
      !scale &&
      /^[a-z]/.test(after) &&
      !/^(?:rs|pkr|rupay|rupees)\b/.test(after)
    )
      return invalid;
    const multiplier = scale ? units.get(scale[1])! : 1;
    try {
      const paisa = parse(raw.replaceAll(",", "")) * multiplier;
      if (!Number.isSafeInteger(paisa) || paisa > 9999999999999) return invalid;
      const chunk = raw + (scale?.[0] ?? "");
      residue = residue.replace(chunk, " ");
      amounts.push({ paisa, raw: chunk });
    } catch {
      return invalid;
    }
  }
  const normalized = normalize(residue);
  const word = words.find((w) => contains(normalized, w));
  if (word) {
    if (
      /\b(?:sawa|sawaa|paune|paunay|saarhay|saadhe|plus|minus)\b/.test(
        normalized,
      )
    )
      return invalid;
    const wordStart = (" " + normalized + " ").indexOf(" " + word + " ");
    const tail = normalized.slice(wordStart + word.length).trim();
    const remainder = tail.replace(/^(?:and|aur) /, "");
    if (
      shortNumbers.some((w) => remainder === w || remainder.startsWith(w + " "))
    )
      return invalid;
    const remaining = normalized.replace(word, "");
    if (
      words.some((w) => contains(remaining, w)) ||
      /\b(?:sau|hundred|thousand|hazaar|hazar|lakh|lac|fifty|pachas|pachaas)\b/.test(
        remaining,
      )
    )
      return invalid;
    amounts.push({ paisa: wordValues.get(word)! * 100, raw: word });
  }
  if (
    !word &&
    /\b(?:hundred|thousand|hazaar|hazar|lakh|lac|crore|sau|million|sawa|saadhe|dedh|dhai)\b/.test(
      normalized,
    )
  )
    return invalid;
  if (amounts.length > 1)
    return {
      error: "I found multiple amounts. Add one transaction at a time.",
    };
  if (!amounts.length) return { error: "How much? Add an amount in rupees." };
  return amounts[0];
}
