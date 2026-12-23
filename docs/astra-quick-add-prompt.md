# Ledgers language data request for Astra 6.3

Copy everything below the divider into a fresh chat. The default run produces files. If the instance only returns text, request one batch per turn using the last section.

---

Act as a Pakistani English and Roman Urdu language editor and test-data designer for Ledgers, a PKR personal finance app. Create original synthetic language resources. Use Latin script only, no Urdu script. Do not use real private records. Do not build the app or write parser code. Your output will be checked by a program and a bilingual reviewer.

## Delivery

When file tools are available, create a downloadable ZIP containing lexicon.jsonl, patterns.jsonl, dev.jsonl, blind.jsonl and manifest.json. Return the ZIP and a short counts/limitations summary only. Work in batches internally. Do not paste the corpus in chat. Never claim to have validated a file without actually doing it.

Use UTF-8 JSON Lines, one complete compact JSON object per line, no comments, no outer arrays, no blank lines. The manifest is one JSON object. Use exactly the keys in the corresponding example. IDs must be unique across files. The examples illustrate the schema and must not be counted toward output. Use lang values en, ur-Latn, mixed. Classify by actual wording, ignoring brand names. Use fictional people and the fixed fixture below.

Aim for 400 useful lexicon records grouped by meaning with at least 1,200 distinct surface forms, 160 compositional patterns, 1,200 development sentences and 300 blind sentences. Quality takes priority. Report genuine shortfalls. Do not inflate counts by swapping numbers or names. Use natural Pakistani chat language with shorthand, code switching and varied word order. Avoid formal translation style.

## Fixed test ledger

- Currency PKR. Money fields are integer paisa, always positive when present. Rs 1,000 = 100000 paisa. Reference date 2026-12-23 in Asia/Karachi. Use calendar dates YYYY-MM-DD.
- People Arsal, Arsalan, Ali, Alina, Ayesha, Ahmed, Sara, Hassan, Bilal, Hamza, Noor, Zain. Speaker is Me. Non-fixture names must be confirmed.
- Accounts Cash, Card, HBL, Meezan, SadaPay, JazzCash, Easypaisa. Primary Card. No custom aliases or prior merchant history. Only Arsal owes Me Rs 2,000 and Me owes only Sara Rs 3,000. Each has one outstanding item. A balance does not prove the intent of new text.
- Categories Food, Fuel, Bills, Payments, Transportation, Shopping, Social, Tea, Health, Salary, Other. Use Tea for chai, Food for meals, Transportation for rides, Fuel for petrol. Use null where evidence is missing. No generic fallback to Other without evidence.
- Intents expense, income, transfer, lent, borrowed, repayment_in, repayment_out, shared, friend_paid. Use null for unresolved intent. Lending creates a debt owed to Me. Borrowing creates a debt I owe. Repayment_in means someone repaid Me. Repayment_out means I repaid someone. Friend_paid means someone covered my personal expense and I owe them. Shared means I paid a bill with identified participants. Transfers are between my accounts, including withdrawals to Cash.

## File 1 — lexicon.jsonl

{"id":"L0001","lang":"ur-Latn","class":"merchant","canonical":"chai","forms":["chai","chaaye","chaye"],"hint":"Tea","context":"beverage purchase","risk":"low"}

class is merchant, category, intent, direction, repayment, account, currency, multiplier, number, date, split, negation or filler. canonical is a short normalized label. forms are literal common strings or short multiword expressions, no regex, no placeholders. hint is a category, intent, fixture account or null. context is a short English condition for use. risk is low, context or protected. Amounts, negation, accounts and loan-direction cues are protected. Keep ambiguous meanings separate with explicit context. Avoid categorizing every use of “diye”, “liye”, “ko”, “se”, “ne”, “kal”, “parson” or “udhar” the same way. Include regional spellings, spacing variants and shorthand. Do not fill the lexicon with artificial random typos.

## File 2 — patterns.jsonl

{"id":"P0001","family":"lend_recipient_first","lang":"ur-Latn","pattern":"{person} ko {amount} udhar diye","intent":"lent","requires":["person","amount"],"guard":"Speaker gave a loan. Exclude negated actions and repayments."}

Patterns are literal token sequences with placeholders chosen from {person}, {person2}, {amount}, {account}, {to}, {merchant}, {date}, {category}, {quantity}. requires lists the unique placeholder names in the pattern without braces. Use one pattern per row. No regex, optional brackets, alternatives or executable expressions. A pattern is evidence for review, never an instruction to post a transaction. Represent meaningful differences in grammar and word order. Use the same family string for close paraphrases. Provide both directions and contrasting repayments.

## Files 3 and 4 — dev.jsonl and blind.jsonl

{"id":"D0001","family":"lend_recipient_first","lang":"ur-Latn","text":"arsal ko 1k udhar diye","status":"draft","intent":"lent","amountPaisa":100000,"people":["Arsal"],"account":null,"to":null,"category":null,"merchant":null,"date":null,"split":null,"ask":[],"tags":["shorthand","direction"],"reason":"Speaker lent to Arsal."}
{"id":"D0002","family":"bare_person_amount","lang":"mixed","text":"Arsal 500 please","status":"clarify","intent":null,"amountPaisa":50000,"people":["Arsal"],"account":null,"to":null,"category":null,"merchant":null,"date":null,"split":null,"ask":["intent"],"tags":["ambiguous"],"reason":"Name and amount do not say why money moved."}

Use D IDs for development and B IDs for blind. Use null for unspecified scalars and [] for unspecified lists. Label explicit evidence only. Do not insert today's date or the primary account as defaults. “Today” explicitly stated resolves to the reference date. When past tense makes kal unambiguous, resolve yesterday. Ask for ambiguous dates. Account is the source for an outflow or transfer, destination for income or other inflow. Only transfers use to. A withdrawal implies Cash as destination. People contains counterparties in mention order. For shared bills list all participants in mention order, placing Me first if included. Use split equal_total, per_person or null. amountPaisa is the stated amount, per participant when per_person. Merchant is the brand or shop explicitly named, otherwise null. Use short English reason and a list of lowercase snake_case tags.

Allowed statuses and expected behavior

- draft means enough evidence to offer one editable transaction. A missing ordinary payment account can use the visible primary default later. Require both accounts on transfers. Keep repayment review in the settlement UI.
- clarify means a specific fact or choice is missing, conflicting, fuzzy or genuinely ambiguous. Keep known fields, use null or [] for unresolved values. Ask is a nonempty array drawn from intent, amount, person, account, to, category, date, split, direction, settlement. Missing debt or overpayment requires settlement review. For a misspelled person do not put a guessed identity into people.
- ignore means no completed event, e.g. negation, future plan, question about balances or unrelated text.
- unsupported means multiple independent transactions, withdrawal with a fee, non-PKR conversion, complex custom split or another unsupported operation. Never turn part of that into a complete draft. For ignore and unsupported use null transaction scalars and empty lists. For all statuses except clarify use an empty ask list.

## Coverage and checks

Target roughly 30% English, 35% Roman Urdu and 35% mixed in each sentence file. Target 60% draft, 25% clarify, 10% ignore and 5% unsupported. Include every intent in both files. Cover meals, tea, fuel, pharmacies, groceries, delivery, transport, telecom, rent, utilities, salary, freelance income, wallet transfers, ATM cash, loans, partial and full repayments, overpayment, friend-paid and shared bills. Vary cities, brands and ordinary unnamed purchases.

Include minimal pairs altering the actor, verb, paid-back marker or negation. Include typos, adjacent swaps, repeated letters, omitted spaces, short forms, ambiguous name prefixes, valid unknown names and brands, Rs/PKR, decimals, South Asian comma grouping, k, hazar, lakh/lac, number words, relative dates and quantities. Include conflicting evidence and examples where a tempting autocorrection would change a correct word. Preserve the pairs within the same split.

Reserve blind sentence constructions before authoring development patterns. Blind families must never appear in patterns or development. No near-duplicate templates across splits even if the names, amounts or spelling change. Common vocabulary may overlap. Use a separate fresh pass for checking who owes whom. Check every numeric conversion, required key, enum, date and ID. Reclassify uncertain labels as clarify. Deduplicate after case and whitespace normalization. Record unresolved lexicon collisions for review.

manifest.json must have keys version (1), files (filename to actual row count), languageCounts and statusCounts (by sentence file), intentCounts (by sentence file with unknown for null), distinctForms (integer), collisions (array of forms with multiple interpretations), checksRun (array), limitations (array). Count only delivered records.

## Text-only fallback

If files are unavailable, emit only 25 complete JSONL records per reply, beginning with lexicon batch 001. No Markdown or commentary. Each next request follows “Continue lexicon batch 002”, “Continue patterns batch 001”, “Continue dev batch 001” or “Continue blind batch 001”. Use IDs with the corresponding L, P, D or B prefix and zero-padded four-digit index starting at 25 × (batch number minus 1) + 1. Stop after the requested batch. Generate the manifest only if the complete output is available for counting.
