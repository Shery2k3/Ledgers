import { defaultAccount, dues, stamp, type Book } from "../ledger.ts";
import {
  contains,
  historyFor,
  lookup,
  matchPattern,
  normalize,
} from "./language.ts";
import { extractWhen } from "./when.ts";
import { extractAmount } from "./amount.ts";
export const kinds = {
  expense: "Expense",
  income: "Income",
  lent: "Lent",
  borrowed: "Borrowed",
  shared: "Shared",
  friend_paid: "Friend paid",
  transfer: "Transfer",
  repayment_in: "Paid you",
  repayment_out: "You paid",
} as const;
export type Intent = keyof typeof kinds;
export type Hint = { intent: Intent; category: string };
export type Draft = Hint & {
  amount: string;
  people: string[];
  account: string;
  to: string;
  date: string;
  title: string;
  each: boolean;
  learned: boolean;
  overpayment: number;
};
export type Problem = {
  error: string;
  online?: boolean;
  choose?: boolean;
  times?: { label: string; value: string }[];
  missing?: string;
};
export function maskText(input: string, b: Book) {
  let masked = " " + normalize(input) + " ";
  for (const [type, names] of [
    ["person", Object.keys(b.people)],
    ["account", Object.keys(b.accounts)],
  ] as const) {
    names
      .sort((a, c) => c.length - a.length)
      .forEach((name, i) => {
        masked = masked.replaceAll(
          " " + normalize(name) + " ",
          " " + type + (i + 1) + " ",
        );
      });
  }
  return masked.trim();
}
function entities(s: string, names: string[]) {
  let rest = " " + s + " ";
  return names
    .map((name) => ({ name, key: normalize(name) }))
    .filter((e) => e.key)
    .sort((a, b) => b.key.length - a.key.length)
    .filter((e) => {
      if (!rest.includes(" " + e.key + " ")) return false;
      rest = rest.replaceAll(" " + e.key + " ", "  ");
      return true;
    })
    .sort(
      (a, b) =>
        (" " + s + " ").indexOf(" " + a.key + " ") -
        (" " + s + " ").indexOf(" " + b.key + " "),
    );
}
export function interpret(
  input: string,
  b: Book,
  accounts: string[],
  categories: string[],
  history = historyFor(b),
  now = stamp(),
  hint?: Hint,
  useLast = false,
): Draft | Problem {
  if (input.length > 240)
    return { error: "Describe one transaction in up to 240 characters." };
  const when = extractWhen(input, now);
  if ("error" in when) return when as Problem;
  input = when.text;
  const dated = when.date;
  let s = normalize(input).replace(/'s\b/g, "");
  for (const p of Object.keys(b.people)) {
    const key = normalize(p);
    if (key.length < 3) continue;
    for (const suffix of ["ko", "se", "ne"]) {
      if (
        contains(s, key + suffix) &&
        !Object.keys(b.people).some((n) => normalize(n) === key + suffix)
      )
        s = (" " + s + " ")
          .replace(" " + key + suffix + " ", " " + key + " " + suffix + " ")
          .trim();
    }
  }
  const hits = lookup(s);
  const has = (re: RegExp) => re.test(s);
  const group = (g: string) => hits.filter((w) => w.group === g);
  const intentHit = (kind: string) =>
    group("intent").some((w) => w.hint === kind);
  if (
    has(
      /\b(?:kisi aur ne|kis ne|kisne|kon tha|kaun tha|someone paid|i forget who)\b/,
    )
  )
    return { error: "Who was involved? Enter their name." };
  if (!s) return { error: "Describe one transaction in up to 240 characters." };
  if (
    group("negation").length ||
    has(
      /\b(?:won't|didn t|didnt|will|might|would|should|could|maybe|planning|remind|tomorrow|tmrw|pending|failed|kaash|kash|nearly|almost|reh gaya|walked away|mil jaye|plan hai|yaad dilana|plan to|soch|how much|kitna|dena hai|lunga|karunga|dunga kal|nahi|naheen|nhi|mat|cancel|next week)\b/,
    ) ||
    input.includes("?")
  )
    return {
      error:
        "This may be a question, plan or failed payment. Describe a completed transaction.",
    };
  if (
    /[$£€%]/.test(input) ||
    group("currency").some((w) => !["rupee", "paisa"].includes(w.key)) ||
    has(
      /\b(?:alag katay|alag kate|kat gaye alag|pound|dollar|usd|eur|aed|gbp|inr|sar|charges|surcharge|commission fee|transfer fee|atm fee|with a fee|plus fee)\b/,
    )
  )
    return { error: "Use one PKR amount. Add a transfer fee during review." };

  if (
    has(
      /\b(?:kuch kam|zara kam|thora kam|thora less|under (?!payments|food|fuel|shopping|other)\w+|shy of|just over|more than|less than|approximately|andazay|andazan|roughly|taqreeban)\b/,
    )
  )
    return { error: "Enter an exact amount." };
  const money = extractAmount(
    input.replace(/\b\d+ (?:din ke liye|days? only)\b/gi, ""),
  );
  if ("error" in money) return money;
  const dates = group("date").filter(
      (d) => !contains(s, d.form + " tak") && !contains(s, "until " + d.form),
    ),
    day = dates[0];
  if (
    has(
      /\b(?:this month(?! s| rent)|last month|last week|pichlay haftay|pichle hafte|mahine|pichlay maheenay|iss month(?! ka rent)|kisi din)\b/,
    ) ||
    (day && !["today", "yesterday", "two_ago", "night"].includes(day.key)) ||
    (/\b(kal|parso|parson)\b/.test(s) &&
      !has(
        /\b(?:diye|diya|liye|liya|tha|thi|thay|the|kia|kiya|kiye|gayi|gaya|mila|mile|khaya|khayi|hua|hui|paid|spent|bought|lent|borrowed|dalwaya|para|pari|milay|nikale|nikaale|aaye|ki|di|pi|bheja|mili|chukaye|bhara|li|khareeda|laga|lagay|bhare|kamaye|gaye)\b/,
      )) ||
    dates.some((d) => day && !day.form.includes(d.form) && d.key !== day.key)
  )
    return {
      error: "Which day? Try today or yesterday, or pick a date in Manual.",
    };
  if (dated && dates.some((d) => d.key !== "night"))
    return { error: "Use one date." };
  const offset = has(
    /\b(?:parso|parson|two days ago|2 days ago|day before yesterday)\b/,
  )
    ? 2
    : has(/\b(?:kal|yday|yesterday|last night)\b/)
      ? 1
      : 0;
  const date = new Date(now.slice(0, 10) + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() - offset);
  const timestamp =
    (dated || date.toISOString().slice(0, 10)) + "T" + when.time;
  if (timestamp > now)
    return {
      error: "Check the time. Enter a transaction that has already happened.",
    };
  const names = entities(
      s.replace(/\bgul ahmed\b/g, "shop"),
      Object.keys(b.people),
    ),
    people = names.map((p) => p.name);
  const ac = entities(s, accounts);
  for (const alias of group("account")) {
    if (
      ac.some(
        (a) =>
          a.key === alias.form ||
          contains(a.key, alias.form) ||
          contains(alias.form, a.key),
      )
    )
      continue;
    const name = accounts.find((a) => normalize(a) === normalize(alias.hint));
    if (!name)
      return {
        error:
          "Which account? “" +
          alias.form +
          "” is not in your ledger. Use an existing account name.",
      };
    if (!ac.some((a) => a.name === name)) ac.push({ name, key: alias.form });
  }
  ac.sort(
    (a, c) =>
      (" " + s + " ").indexOf(" " + a.key + " ") -
      (" " + s + " ").indexOf(" " + c.key + " "),
  );
  if (!ac.length && has(/\bvia [a-z]/))
    return {
      error: "Which account? Use an existing account name after “via”.",
    };
  const merchant = group("merchant")[0];
  const cat = group("category").find((w) => w.hint !== "Other");
  const slots: [string, string][] = [
    [normalize(money.raw), "amount"],
    ...names.map((n) => [n.key, "person"] as [string, string]),
    ...ac.map((a) => [a.key, "account"] as [string, string]),
  ];
  if (merchant) slots.push([merchant.form, "merchant"]);
  if (day) slots.push([day.form, "date"]);
  if (cat) slots.push([cat.form, "category"]);
  const pattern = matchPattern(s, slots);
  const actor = names[0]?.key;
  const from =
    !!actor &&
    [
      "from " + actor,
      actor + " se",
      actor + " say",
      actor + " ne",
      actor + " lent me",
      actor + " loaned me",
      actor + " paid me",
      actor + " repaid",
      actor + " returned",
    ].some((t) => contains(s, t));
  const toward =
    !!actor &&
    [
      "to " + actor,
      actor + " ko",
      "repaid " + actor,
      "paid " + actor,
      "lent " + actor,
      "loaned " + actor,
      actor + " borrowed",
      "returned " + actor,
    ].some((t) => contains(s, t));
  const withdrawal = has(
    /\b(?:withdraw|withdrawal|withdrew|drew|atm|nikaal|nikaale|nikale|nikala|nikaala|cash out|took .+ out in cash)\b/,
  );
  const repaid = has(
    /\b(?:repaid|repay|repayment|wapas|wapis|back|lauta|lautaya|lautaye|return kiye|returned|chuka diye|chuka diya|chukaya|chukaye|loan clear|partial payment)\b/,
  );
  const loan = has(
    /\b(?:udhaar|udhar|udhr|qarz|karz|loan|loaned|lent|lend|borrow|borrowed|lended)\b/,
  );
  const friend = has(
    /\b(?:i owe|covered my|lautaunga|lautane hain|deney hain unko|dene hain unko|cover kiye|mere zimme|unka udhaar|cover kiya|mere liye diye|mera kharcha|mujh pe udhaar|meri jagah|mujhe wapas dene|mere kiraye|mera kiraya bhara)\b/,
  );
  // A joint meal with the speaker implies the speaker paid. Verify every
  // participant before offering an equal split, including unknown names.
  const meal = s.match(
    /^(?:(?:aaj|kal|today|yesterday) )?(.+?) ((?:kfc |pizza hut )?(?:burgers?|dinner|lunch|breakfast|pizza|chai|tea|khana|biryani|briyani|biriyani|nashta|meal))\b/,
  );
  const prefix = meal?.[1] ?? "";
  const together =
    !!meal &&
    /\b(?:mene|maine|main ne|mein ne|me|i)\b/.test(prefix) &&
    /\b(?:and|aur|or|with)\b/.test(prefix) &&
    !loan &&
    !repaid &&
    !friend &&
    !has(/\b(?:paid|pay|covered|owe|split|gave|received)\b/);
  const share =
    together ||
    has(
      /\b(?:split|equal|barabar|each|per person|per head|half half|fi kas|fee kas|aadha aadha|baant|shares|divide)\b/,
    );
  if (share && has(/\b(?:excluding|without) (?:me|myself)\b/))
    return { error: "Choose the participants and shares in Manual." };
  const withPeople = share
    ? s.match(
        /\b(?:(?:split|divide|divided)\b.*?\b(?:with|between|among)|each with|per person with|per head with)\s+(.+)/,
      )?.[1]
    : undefined;
  let sharedPeople = people;
  if (together || withPeople) {
    let list = together ? prefix : (withPeople ?? "");
    if (withPeople && !together)
      for (const suffix of [
        normalize(money.raw),
        ...ac.map((a) => a.key),
        ...dates.map((d) => d.form),
      ])
        list = (" " + list + " ").replace(" " + suffix + " ", " ").trim();
    const participants = entities(list, Object.keys(b.people));
    sharedPeople = participants.map((p) => p.name);
    if (together && people.some((p) => !sharedPeople.includes(p)))
      return { error: "Confirm who paid and the split in Manual." };
    for (const { key } of participants)
      list = (" " + list + " ").replaceAll(" " + key + " ", "  ").trim();
    const missing = list
      .replace(
        /\b(?:main ne|mein ne|mene|maine|me|i|ne|and|aur|with|had|ate|got|ordered|went for|apni|apna|ki|ka|for|from|on|via|using|total|each|per person|per head|equally|pkr|rs|rupees)\b/g,
        " ",
      )
      .trim()
      .split(/\s+/)[0];
    if (missing || !sharedPeople.length)
      return {
        error: "Use the exact name of everyone sharing this bill.",
        missing,
      };
  }
  if (
    has(/\b(?:ko|ne)\b/) &&
    !people.length &&
    ac.length < 2 &&
    !intentHit("income") &&
    !loan &&
    !repaid &&
    !friend &&
    !share &&
    !has(
      /\b(?:tailor|landlord|pharmacy|dawa|electric|darzi|silai|doctor|driver|rikshay|delivery|pohanchane|client|kal|aaj|raat|dec)\b/,
    ) &&
    !dated
  )
    return {
      error: "Use the exact name of a person in People, or add them in Manual.",
    };
  const unknown = {
    error:
      "Was this spending, income or something else? Add a verb or choose a type.",
    online: true,
    choose: true,
  };
  if (
    has(
      /\b(?:forgot|direction bhool|unclear|or|ya|ya phir|unclear|unsure|ya to|ya shayad|pta nahi|pata nahi)\b/,
    )
  )
    return { error: "Choose one amount, account and transaction type." };
  const meSource = has(/\b(?:from me|mujh se|mujhse|mere se)\b/);
  const meDestination = has(/\b(?:to me|mujhe|mujhko|mjhe)\b/);
  const takingBack = has(/\b(?:liye|liya|li|took|collected|got|received)\b/);
  const givingBack = has(/\b(?:diye|diya|di|paid|sent|returned|repaid)\b/);
  const escape = (value: string) =>
    value.replace(/[.*+?^$\{\}()|[\]\\]/g, "\\$&");
  const description = (
    together ? input.slice(input.toLowerCase().lastIndexOf(meal![2])) : input
  )
    .replace(new RegExp(escape(money.raw), "i"), " ")
    .replace(
      /\b(?:rs\.?|pkr|rupees|spent|paid|had|ate|bought|yesterday|today|kal|aaj|for|at|on|via|by|from|se|pe|mein|my|i)\b/gi,
      " ",
    )
    .replace(/\b(?:khaya|khayi|kia|kiya|each|ka|ki|ko)\b/gi, " ");
  const cleanTitle = ac
    .reduce(
      (title, { key }) =>
        title.replace(new RegExp("\\b" + escape(key) + "\\b", "gi"), " "),
      description,
    )
    .replace(/\s+/g, " ")
    .trim();
  const personal = history.find(({ key }) => key === normalize(cleanTitle));
  let intent: Intent | undefined;
  if (pattern === "unknown" && !hint) return unknown;
  if (together) intent = "shared";
  else if (
    has(
      /\b(?:divide equally|thirds|half mera|half main|half mine|fi banda|aadha mera|ek tihai|a head|one third each|aadhe mere|baantenge|equal shares|split equally)\b/,
    )
  )
    intent = "shared";
  else if (
    repaid &&
    actor &&
    from &&
    takingBack &&
    !givingBack &&
    has(/\b(?:i|maine|mene|main ne|mein ne)\b/)
  )
    intent = "repayment_in";
  else if (repaid && actor && !friend && (meSource || meDestination)) {
    if (meSource === meDestination || (meSource && givingBack && takingBack))
      return unknown;
    intent = meSource ? "repayment_out" : "repayment_in";
  } else if (
    repaid &&
    !loan &&
    actor &&
    ((takingBack && contains(s, actor + " ko")) ||
      (givingBack && contains(s, actor + " se")))
  ) {
    return { error: "Who paid whom? Say who gave the money back." };
  } else if (
    loan &&
    !repaid &&
    actor &&
    ["lent", "loaned", "borrowed"].some((verb) =>
      s.startsWith(actor + " " + verb + " "),
    ) &&
    !meSource &&
    !meDestination &&
    !has(/\b(?:lent me|loaned me)\b/)
  )
    return { error: "Who received the loan? Say who lent money to whom." };
  else if (loan && !repaid && has(/\b(?:borrowed|took a loan)\b.*\bfrom me\b/))
    intent = "lent";
  else if (
    loan &&
    !repaid &&
    has(/\b(?:gave me|lent me|loaned me|i borrowed|i took|maine liya)\b/)
  )
    intent = "borrowed";
  else if (
    has(
      /\b(?:in debt to|taking a loan|loan from|owe .+ for a loan|borrowed money from)\b/,
    ) &&
    !repaid
  )
    intent = "borrowed";
  else if (
    loan &&
    has(/\b(?:mere diye hue|i gave|spotted|loan to|spot|lent money to)\b/) &&
    !repaid
  )
    intent = "lent";
  else if (
    has(
      /\b(?:wapas karna hai|i owe them for|mujhe wapas karne|paid on my behalf)\b/,
    )
  )
    intent = "friend_paid";
  else if (
    !from &&
    has(
      /\b(?:installment|instalment|my debt|chuka ke|loan ki qist|meri qist|wapas kar diye)\b/,
    ) &&
    !has(/\b(?:he paid|she paid|unhon ne)\b/)
  )
    intent = "repayment_out";
  else if (has(/\b(?:recovered|squared up with me|paid off .+ owed me)\b/))
    intent = "repayment_in";
  else if (pattern && Object.hasOwn(kinds, pattern)) intent = pattern as Intent;
  else if (friend || (from && has(/\bpaid .+ for my\b/)))
    intent = "friend_paid";
  else if (share) intent = "shared";
  else if (
    repaid &&
    (people.length ||
      loan ||
      has(/\b(?:repay|repaid|wapas|wapis|repayment|lauta|lautaya|lautaye)\b/))
  ) {
    if (
      has(/\b(?:chuka diye|chuka diya|loan clear|return kiye)\b/) &&
      !has(/\bne\b/)
    )
      intent = "repayment_out";
    else if (
      has(/\b(?:i paid|maine|main ne|i repaid|my loan back|i returned)\b/) ||
      (toward && !from)
    )
      intent = "repayment_out";
    else if (
      from ||
      has(
        /\b(?:paid me|repaid me|repayment .+ (?:receive|recieve)|got .+ back|received .+ back|wapas milay|wapas mile|ne .+ wapis|ne .+ wapas)\b/,
      )
    )
      intent = "repayment_in";
    else if (has(/^(?:repaid|returned|paid back)\b/)) intent = "repayment_out";
  } else if (loan) {
    if (
      has(
        /\b(?:borrowed from me|borrowed .+ from me|mujh se .+ (?:liye|borrow)|mujhse .+ liye|i lent|i loaned)\b/,
      )
    )
      intent = "lent";
    else if (
      has(/\b(?:lent me|loaned me|i borrowed|ne mujhe|ne mjhe|ne mujhko)\b/)
    )
      intent = "borrowed";
    else if (from !== toward) {
      if (has(/\bne\b/) && has(/\b(?<!ke |is )(?:liye|liya|borrow|borrowed)\b/))
        intent = "lent";
      else if (
        !has(/\bne\b/) &&
        ((from && has(/\b(?:diye|diya)\b/)) ||
          (toward && has(/\b(?<!ke |is )(?:liye|liya)\b/)))
      )
        return unknown;
      else intent = from ? "borrowed" : "lent";
    } else if (has(/\b(?:loaned|lent|lend)\b/)) intent = "lent";
    else if (has(/\b(?:borrow|borrowed)\b/)) intent = "borrowed";
  } else if (
    withdrawal ||
    has(/\b(?:transfer|transferred|moved|topped up|deposit|deposited)\b/) ||
    (ac.length >= 2 &&
      has(
        /\b(?:se|to|from|bheje|sent|daale|jama|debit|credit|debited|source|credited)\b/,
      ))
  )
    intent = "transfer";
  else if (
    people.length ||
    has(/\b(?:ne mujhe|sent to|owe|paid me|\w+ne mujhe|\w+ko .+ diye)\b/)
  )
    intent = hint?.intent;
  else if (
    has(
      /\b(?:made .+ from|received my .+ pay|take home pay|net pay|aaye mehnatanay|tuition brought in|muawza|earning|tutoring|salary|tankhwa|tankha|earn|aaye inaam|aaye jeet|income|freelanc\w*|client|gaahak|kamaye|earned|my pay|private lessons|kamai|bonus|inaam|wages)\b/,
    ) ||
    intentHit("income")
  )
    intent = "income";
  else if (
    cat ||
    merchant ||
    personal ||
    intentHit("expense") ||
    has(
      /\b(?:stitching|meal|roll|doctor|mad mein|kharcha|pohanchane|chicken|bought|paid|spent|spend|pay kiye|pay kiya|lagay|khareedne|tohfay|chuka diye|ticket|rikshay|specialist|nashtay|fries|rice|kharch|expense|had|ate|khaya|khana|khane|kiraya|rolls|samosay|delivery|petrol|petorl|burger|burgre|lunch|taxi)\b/,
    )
  )
    intent = "expense";
  if (loan && !people.length)
    return {
      error: "Use the exact name of a person in People, or add them in Manual.",
    };
  if (!intent && hint) intent = hint.intent;
  if (!intent) return unknown;
  if (loan && repaid && !friend && !intent.startsWith("repayment"))
    return unknown;
  if (
    intent === "shared" &&
    (people.some((person) => contains(s, normalize(person) + " paid")) ||
      has(
        /\b(?:they paid|he paid|she paid|paid by|covered it|ne pay kiya|ne pay kia|ne bill diya)\b/,
      ))
  )
    return { error: "Confirm who paid and the split in Manual." };
  const direct = [
    "lent",
    "borrowed",
    "friend_paid",
    "repayment_in",
    "repayment_out",
  ].includes(intent);
  if (
    (direct && people.length !== 1) ||
    (intent === "shared" && !sharedPeople.length)
  )
    return {
      error: "Use the exact name of a person in People, or add them in Manual.",
    };
  if (!direct && intent !== "shared" && people.length && !hint) return unknown;
  if (intent === "shared" && !withPeople && has(/\b(?:with|aur|and)\s+\w+$/)) {
    const last = s.split(" ").at(-1)!;
    if (
      !/\d/.test(last) &&
      !names.some((n) => n.key.endsWith(last)) &&
      !ac.some((a) => a.key.endsWith(last)) &&
      !["me", "i", "main", "today", "yesterday", "kal"].includes(last)
    )
      return { error: "Check that everyone in this split is in People." };
  }
  if (
    intent === "shared" &&
    has(
      /\b(?:kaise|divide(?! equally)|unequal|custom|excluding (?:me|myself)|without (?:me|myself)|i owe|paid by)\b/,
    )
  )
    return { error: "Choose the participants and shares in Manual." };
  let overpayment = 0;
  if (intent.startsWith("repayment")) {
    const outstanding = dues(b, people[0]).reduce(
      (n, d) => n + Math.max(0, d.left * (intent === "repayment_in" ? 1 : -1)),
      0,
    );
    if (!outstanding)
      return {
        error:
          "No matching open debt for " +
          people[0] +
          ". Check the direction in People.",
      };
    overpayment = Math.max(0, money.paisa - outstanding);
  }
  let account =
      ac[0]?.name || defaultAccount(b, accounts, kinds[intent], useLast),
    to = "";
  if (intent === "transfer") {
    if (ac.length > 2) return { error: "Name just the two accounts." };
    if (withdrawal) {
      to = accounts.find((a) => normalize(a) === "cash") || "";
      account = ac.find((a) => a.name !== to)?.name || "";
    } else {
      const sources = ac.filter(({ key }) =>
        [
          "from " + key,
          "from my " + key,
          "from my own " + key,
          "source mera " + key,
          "source " + key,
          "debited " + key,
          key + " se",
        ].some((t) => contains(s, t)),
      );
      const destinations = ac.filter(({ key }) => contains(s, "to " + key));
      if (
        sources.length > 1 ||
        destinations.length > 1 ||
        (sources.length && destinations[0] === sources[0])
      )
        return { error: "Use one source and one destination account." };
      const reverse =
        ac.length === 2 &&
        (sources.length ? sources[0] === ac[1] : destinations[0] === ac[0]);
      account = ac[reverse ? 1 : 0]?.name;
      to = ac[reverse ? 0 : 1]?.name;
    }
    if (!account || !to || account === to)
      return { error: "Which accounts? Try “Card to Cash 500 transfer”." };
  } else if (ac.length > 1)
    return { error: "Which single account did you use?" };
  const explicit = entities(s, categories)[0]?.name;
  const learned = !!personal && intent === "expense";
  if (
    learned &&
    !ac.length &&
    personal.account &&
    accounts.includes(personal.account)
  )
    account = personal.account;
  const category =
    explicit ||
    (learned && personal.category) ||
    (intent === "income"
      ? has(/\b(?:salary|tankhwa|tankha|pay|wages)\b/)
        ? "Salary"
        : "Other"
      : has(/\b(?:chai|chaaai|tea|teas|doodh patti)\b/)
        ? "Tea"
        : has(/\b(?:petorl|petrol|diesel)\b/)
          ? "Fuel"
          : has(
                /\b(?:buffet|daawat|dinner|burger|burgre|biryani|briyani|biriyani|khane|samosay|samoson|roll|rolls|samosas|milk|eggs|chicken|khana|meal|fries|rice|nashtay|ate at)\b/,
              )
            ? "Food"
            : has(
                  /\b(?:taxi|ride|rikshay|fare|ticket|bus|sawari|get home|get to the)\b/,
                )
              ? "Transportation"
              : has(
                    /\b(?:maalik|landlord|paani ki mad|gas ki mad|electric|sewerage|nikaasi|rent|bill|dukaan ka kiraya|mera kiraya|ghar ka kiraya|internet|bundle)\b/,
                  )
                ? "Bills"
                : has(/\b(?:dawa|doctor|tablets|specialist|syrup)\b/)
                  ? "Health"
                  : has(
                        /\b(?:stitching|darzi|silai|towels|bedsheets|tauliye|clothes)\b/,
                      )
                    ? "Shopping"
                    : has(/\btohfay\b/)
                      ? "Social"
                      : cat?.hint ||
                        merchant?.hint ||
                        hint?.category ||
                        "Other");
  return {
    intent,
    overpayment,
    amount: String(money.paisa / 100),
    account,
    to,
    date: timestamp,
    people: intent === "shared" ? sharedPeople : people,
    each:
      has(
        /\b(?:each|per person|per head|a head|fi kas|fi banda|fee kas|apiece)\b/,
      ) && !has(/\b(?:half each|half main|half mera|one third each|thirds)\b/),
    title: withdrawal
      ? "ATM withdrawal"
      : direct || intent === "transfer"
        ? ""
        : learned
          ? personal.title
          : cleanTitle,
    category: categories.includes(category)
      ? category
      : categories.includes("Other")
        ? "Other"
        : categories[0],
    learned,
  };
}
