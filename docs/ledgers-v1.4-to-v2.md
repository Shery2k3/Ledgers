# Ledgers transaction entry plan

Planning proposal against v1.3.0. No change to production data, dependencies or deployment is needed to review this plan.

| Release | What the user gets | Boundary |
| --- | --- | --- |
| 1.4 | Repeat, better account defaults and an ATM shortcut in the existing form | No free-text parser, AI calls, fees or arithmetic input |
| 2.0 | English and Latin-script Roman Urdu Quick Add, typo suggestions, personalization and optional online interpretation | One transaction per submission, reviewed before saving |
| Later | Transfer fees, in-app calculator, then consider multiple entries and voice | Never silently drop a fee or part of a sentence in v2 |

## 1.4 implementation order

### 1. Establish one path from draft to entry

- Capture the current manual form's output in tests before extraction. Include Expense, Income, Transfer, Shared in each split mode, Friend paid, Lent, Borrowed, Opening debt and I owe. Cover fractional rupees, splits with a remainder, and edits with existing repayments.
- Move the construction logic in `app/forms.tsx` into a UI-independent TypeScript module such as `app/transactionDraft.ts`. Keep the component responsible for input state, visibility, focus and error display. Pass the current Book, available choices, draft, and an explicit create or edit operation. Inject date and fresh ID for repeatable tests.
- Draft fields are form values. Keep the amount as decimal text while editing. Use the existing `parse` function for integer paisa, `bill` and `split` for shares, and `checkAllocations` on edits. Require a valid account where money moves, distinct transfer accounts, eligible people, positive amounts and valid categories for new entries. Preserve existing editing behavior for older records.
- Produce a new Book without mutating the original. Keep the current revision check, local snapshots, cloud pending signal and Undo in `app/page.tsx` and `app/vault.ts`. Create generates a fresh ID on submission. Only edit can retain the old ID. Handle a failed save without losing form input. Double taps must commit once.
- Leave imported corrections, offsets and repayments on their existing flows. In v2 an interpreted repayment opens Settle with a suggested direction, person and amount. Let the user review debts and any overpayment there. A sentence cannot supply payment allocations.

### 2. Repeat a transaction

- Open a transaction from Recent activity or Activity. Place **Repeat** beside Edit, away from Delete. It opens **New transaction** with the amount selected on desktop and editable on mobile. Use today's local date and current time. Cancel returns to the source detail. Save closes the form and makes one new record. Undo removes that record alone.
- Start with ordinary Expense, Income and Transfer. Carry description, amount, account, visible category or destination as applicable. Use a field allowlist. Never copy archive, source, correction, payment, overpayment, debt, ID or audit fields. Require replacement of a hidden category. Exclude opening balances, adjustments, imports, archived records, shared bills, loans, repayments and offsets. Expand after reviewing real use.
- Model Repeat as a new draft initialized once. Switching between Repeat, Edit and a blank form must never leak values. Keep repeat available offline.

### 3. Account defaults

Ledgers already has a primary account in `app/preferences.tsx`. Keep that default and offer **Use last account** beside the existing primary selection in device settings. Default off. Explain that it applies to new expenses and income separately.

1. Keep a user's explicit choice for the open form, including a valid value supplied by Edit, Repeat or a shortcut.
2. When enabled, suggest the account from the most recently added eligible entry of the same kind in the current Book. Use insertion order, ignoring imported, archived, opening and adjustment rows. A backdated entry may still be the most recently added. Skip missing accounts.
3. Otherwise use the primary account and existing fallback. Never change a manually selected account while the user is typing. Use the primary account for ordinary transfers and lending unless explicitly selected.

Store only the toggle alongside existing device preferences. Reading the account from saved records avoids a separate write that could survive Undo. Test account renames, no prior entry, switching kinds, failed saves, reload, sign-out, guest isolation and sync replacement.

### 4. ATM withdrawal

Add **Withdraw cash** inside More, beside Transfer. Open a normal Transfer with Cash as destination, a different primary source if available, and editable description “ATM withdrawal”. If multiple sources exist and the primary is Cash, ask for the source. If Cash has been renamed or is absent, show the destination picker without guessing. With one account, explain the need for a second and link to account setup. Never create an account automatically.

Show **From**, **To**, amount and the existing Save action. A Rs 10,000 withdrawal decreases the source by Rs 10,000 and increases Cash by Rs 10,000. Spending, income and net position are unchanged. Fees remain a separate manual expense until the later release.

### 5. Visual and release checks

Preserve Ledgers' Outfit typeface, hierarchy, Lucide icons, navigation and spacing. Keep the existing Overview action count. Show one primary Save action, comfortable touch targets, visible focus and no layout shift as validation appears. Use existing GSAP conventions for a short transition into a prefilled form. Respect reduced motion, hide-balances mode and the mobile keyboard. Keep decorative motion away from money fields.

Run the unit suite and add browser coverage alongside `tests/entry.mjs` and `tests/phone.mjs`. Verify the production offline build, signed-in sync with disposable data, old backup restore, reports, keyboard flow, 360 px phone layout and desktop. Assert a repeated transfer survives export and restore, creates one revision and reverses cleanly. Update package/release history and the offline cache through the normal release workflow only when verified. No Book migration planned.

## 2.0 Quick Add

### Interaction

Prototype a single line at the top of Add transaction with a visible Manual choice. Compare with direct access from Overview on phones, measuring taps to first keystroke. Keep the existing manual path immediately available. Type “arsal ko 1k udhar diye” and show **Lent Arsal Rs 1,000** with “Arsal owes you” and the proposed account and date. Tap a field to correct it. Show a single targeted question for ambiguity. Preserve all resolved fields when switching to the full form. A manual correction wins over subsequent suggestions.

Show up to three completions in a compact list anchored to the input. Support touch, arrow keys, Enter to accept the active suggestion and Escape to dismiss. Enter used for completion must never also save. Do not replace the typed text silently. A pending network reply cannot overwrite a newer edit. Explicit Save and existing Undo for every entry.

### Local interpretation

1. Keep original text and offsets. Normalize case, punctuation and whitespace on a working copy. Tokenize mixed English and Roman Urdu without discarding short words such as ko, se, ne, li, di or negation.
2. Protect money, dates, quantities and account identifiers from autocorrect. Recognize Rs, PKR, commas, decimals, k, hazaar, lakh/lac, common number words and quantities such as “2 burgers 500”. Normalize to decimal rupees and validate exact paisa. Ask on unresolved multiple amounts. Use local calendar dates. “Kal” needs tense or clarification.
3. Match existing people and accounts by exact multiword name and approved alias. Use longest matching phrases before single words. Resolve who acted, who received money, whether it is new debt or repayment, and whether the transaction actually happened. Never reduce “diye” to Lent or “liye” to Borrowed in isolation.
4. Apply explicit category, then user mapping, strong personal history, then built-in merchant hints. Require a visible category. Suggest the configured account visibly when unspecified. Never infer a person from the first dropdown item.
5. Return a partial draft plus unresolved fields and evidence for each field. Separate incomplete text, ambiguous intent and unsupported operations. Negation, hypothetical plans, unsupported fees, multiple independent events and conflicting amounts must block saving the draft as-is.

**Fuzzy lookup.** Start with exact maps, a token trie for phrases and a sorted prefix index for completions. For unknown words, compare plausible length buckets with bounded Damerau–Levenshtein distance including adjacent swaps. Start with no automatic fuzzy matches at 1–3 characters, one edit at 4–6 and two at 7+. Rank by context, exact prefix, user history and distance. Require a clear lead to prefill a harmless merchant suggestion. Show ties. Short brands like KFC need exact aliases or explicit suggestion acceptance. Never silently change numbers, names, accounts, negations or money direction. Try a SymSpell deletion index only if measured lookup latency warrants the extra memory.

### Personalization and storage

| Knowledge | Where it lives | Update policy |
| --- | --- | --- |
| Reviewed public words, variants, phrase patterns | Versioned static assets included in the offline build | Release updates |
| Merchant and account tendencies | In-memory index per active Book | Rebuild from saved entries on revision or account change |
| Explicit shortcuts such as “office chai” → Tea | Optional device preferences stored in Dexie | Only on explicit Remember, with review, remove and clear controls |
| Synthetic test sentences | Development fixtures outside public assets | Never bundled, uploaded or synced |

Start with normalized full descriptions for custom merchants and known merchant spans for recognized brands. Exclude generic category-only titles, imported history, opening balances, adjustments, archived records and people transactions. Suggest a category after two matching examples, requiring at least 80% agreement among the latest ten relevant entries. These thresholds are hypotheses. A correction changes the evidence on save. One-off exceptions must remain possible. Never learn amounts, loan direction or permissions. Test conflicting history, Undo, edit, delete, restore and reset.

The current cloud API syncs a whole Book with a 1,800,000-byte limit. A signed-in device can rebuild the same history-based suggestions after sync. This adds no ledger bytes, separate Mongo writes or model training. Existing preferences are scoped by user or guest, encrypted locally for signed-in users and local-only for guests. They are outside backups and sync. Clear or invalidate shortcuts on ledger replacement/reset and reconcile renames, hidden categories and stale accounts. Clear in-memory state on logout. If cross-device custom shortcuts become essential, design a small versioned per-user settings record with deletion and conflict rules separately. Avoid raw prompt logs.

### Optional Cloudflare fallback

Propose opt-in online help via a dedicated Next.js POST route on Vercel. Start with signed-in, rate-limited requests and a server-only provider token. Keep guest and offline parsing local. Only call after submission for difficult phrasing. Ask the user directly for missing facts or genuine ambiguity. Send the minimal text with recognized people and accounts replaced by temporary labels where possible. Explain that unrecognized details may still reach the provider. Never send the Book, history or balance list.

Benchmark Llama 3.1 8B Fast and Qwen3 30B A3B on the same held-out cases before selecting a model. Verify current endpoint support and structured response behavior. Validate returned fields against a strict allowlist and original amount evidence, resolve entities locally and reject contradictions. No tool access or writes for the model. Keep the free plan, a global request budget, short timeout and local fallback for invalid output, quota exhaustion or network loss. Recheck [pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) and [JSON mode](https://developers.cloudflare.com/workers-ai/features/json-mode/) at implementation.

### Evaluation and launch criteria

Use the companion Astra prompt. Review the dictionary separately from examples. Validate schema, labels, currency conversion, balanced coverage, collisions and near duplicates before importing. Keep blind test phrase families out of rule development and add independently written examples. Report exact draft accuracy, clarification rate, loan direction errors, incorrect corrections, latency and provider calls separately for each language and intent. Compare local-only with hybrid on identical input. Proposed gates include zero wrong ready-to-save amounts or debt directions in the reviewed critical suite, zero silent writes, full manual fallback and local suggestions within 50 ms at p95 on a representative phone. These are targets, not measured results.
