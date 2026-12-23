import { parse } from "./ledger.ts";

// Evaluate products before sums and round only the final rational to paisa.
export function calculate(expression: string) {
  const text = expression
    .replaceAll("×", "*")
    .replaceAll("÷", "/")
    .replaceAll("−", "-")
    .trim();
  if (
    text.length > 100 ||
    !/^\d+(?:\.\d{1,2})?(?:\s*[+*/-]\s*\d+(?:\.\d{1,2})?)*$/.test(text)
  )
    throw Error(
      "Enter a complete calculation with up to two decimals per number.",
    );
  const tokens = text.split(/\s*([+*/-])\s*/);
  const number = (s: string) => BigInt(parse(s, true));
  let sum = 0n,
    divisor = 1n;
  let term = number(tokens[0]),
    denominator = 100n;
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i],
      value = number(tokens[i + 1]);
    if (op === "*") {
      term *= value;
      denominator *= 100n;
    } else if (op === "/") {
      if (!value) throw Error("Cannot divide by zero.");
      term *= 100n;
      denominator *= value;
    } else {
      sum = sum * denominator + term * divisor;
      divisor *= denominator;
      term = op === "-" ? -value : value;
      denominator = 100n;
    }
  }
  const numerator = sum * denominator + term * divisor;
  divisor *= denominator;
  const paisa = (numerator * 100n + divisor / 2n) / divisor;
  if (paisa <= 0n) throw Error("Use a result of at least one paisa.");
  const result =
    String(paisa / 100n) + "." + String(paisa % 100n).padStart(2, "0");
  parse(result);
  return result;
}
