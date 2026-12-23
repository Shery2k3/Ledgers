# Ledgers roadmap and session handoff

## Release order

**v2.2.0 release candidate · 23 December 2026.** Combines both convenience batches on top of v2.0.0 Hybrid Quick Add. See hybrid-feature-testing.md for the independent language pass. This supersedes the order in docs/ledgers-v1.4-to-v2.md. Check Git and Vercel for publication status. No live Cloudflare calls during testing.

### Convenience features and verification

- app/page.tsx and app/forms.tsx open Repeat from eligible expense, income and transfer details with a new timestamp and fresh ID on save. Closing returns to the original. Add → More → Withdraw cash prefills a transfer. Confirm missing accounts manually.
- app/ledger.ts owns repeat eligibility, account defaults, ATM selection and fee math. Transfer.cash is the negative full debit, Transfer.spend is the fee, and transferred(entry) is the destination credit. Existing zero-fee rows work directly. Older app builds credit the full debit, so update synced clients before using fee-bearing transfers. Edit, delete and Undo operate on one entry. app/backup.ts checks this shape. app/report.ts and app/transactions.ts count only the fee as spending and exclude it from destination-only exports.
- app/preferences.tsx stores the optional useLast toggle per device profile. Expense and Income separately use the latest eligible insertion. app/quick/interpret.ts gives explicit and learned accounts priority. Add fees in transfer review, one amount in Quick Add text.
- app/AmountCalculator.tsx and app/calculator.ts implement the inline keypad and exact rational arithmetic with operator precedence and one final rounding to paisa. Use the calculator beside the main transaction amount.
- npm test passed 40 tests including tests/convenience.test.mjs. npm run build, npm run test:cloud (disposable MongoDB, mock provider), npm run language:test and the harder set passed at the v2.0 regression baseline. Run node tests/convenience.mjs and node tests/quick.mjs against the production build via LEDGERS_TEST_URL for Chrome phone, desktop and offline checks.

## Source map

- Ledgers_PKR/ contains user-provided Astra data. manifest.json lists counts and caveats. lexicon.jsonl and patterns.jsonl supply language rules. dev.jsonl is development data and blind.jsonl is reserved for evaluation. Never ship sentence files or real user data. docs/astra-quick-add-prompt.md defines the test ledger and schema.
- app/page.tsx owns dialogs, save, revision and Undo. app/forms.tsx owns Add and Payment. app/ledger.ts handles integer paisa, splits, dues and settlements. app/preferences.tsx owns device settings. app/vault.ts and app/cloud.tsx handle Dexie and sync. app/backup.ts validates the Book. app/api/cloud/route.ts owns authentication and MongoDB.
- app/releases.json, package.json, package-lock.json, scripts/offline.mjs and tests/releases.test.mjs cover release metadata and offline builds.
- Read AGENTS.md and the local Next guides before changing code. Start npm run dev -- -H 127.0.0.1 -p 3001 and use http://localhost:3001 in the visible in-app browser. The numeric host on this machine showed an older offline shell. Each origin has separate storage. Never clear user data to refresh a preview. See README.md for disposable account tests.

## v2.0.0 handoff · 23 December 2026

Built in the working tree. Check Git and Vercel for deployment status before publishing. The local release does not require a database migration. Online classification was tested with a mock, not live credentials. Keep the current scope until real-world language and mobile checks are complete.

Verified the production build, 31 unit tests, both corpus checks, Chrome phone and desktop smoke tests including offline repayment, and the disposable cloud integration suite. No external publication or live provider request during development.

Quick Add now recognizes joint meals with named friends and assumes the user paid. A total is split equally including Me. “Each” is a per-person amount. Review missing names before adding them. Keep unequal custom divisions manual. The starter loan example always uses X.

| Path | Responsibility |
| --- | --- |
| scripts/index-language.mjs | Check manifest counts, IDs, pattern slots, example deduplication and dev/blind family separation. Compile static runtime data. |
| app/quick/language.json | Generated 39,916-byte index of 401 lexical groups and 195 patterns. Regenerate with npm run language:index after source changes. Keep this file in Git. |
| app/quick/language.ts | Token trie, pattern lookup, prefix suggestions, bounded spelling distance with adjacent transpositions, history summaries |
| app/quick/amount.ts | Numeric PKR formats, scale suffixes, number words, quantity handling and exact paisa validation |
| app/quick/when.ts | Extract named dates and clock spans before pricing. Yearless dates use the most recent occurrence. Ambiguous baje times prompt for AM or PM. |
| app/quick/interpret.ts | Local interpretation, dates, people, transfers, debt direction, category and account hints, settlement checks and masking |
| app/quick/QuickAdd.tsx and quick.css | Overview dialog, autocomplete, sample sentences, review, new person confirmation and opt-in online help |
| app/forms.tsx | Existing Add and Payment take a draft. All commits still go through normal forms and their validation. |
| app/quick/provider.ts | Cloudflare REST classification and strict response allowlist. The browser uses the validator only. |
| app/api/cloud/route.ts and app/vault.ts | Authenticated interpret action on existing cloud API. Reuses user, origin and session checks and Mongo limits. |
| scripts/evaluate-language.mjs | Fixture ledger from the Astra prompt. Checks draft intent, integer amount, people, specified category and accounts, date and split mode. Excludes descriptions. |
| tests/quick.test.mjs, tests/quick.mjs, tests/cloud.mjs | Parser and provider unit tests, Chrome smoke test, disposable MongoDB integration with mock AI |

### Runtime behavior

Open Overview → Quick Add. Type a single completed transaction. Review before saving. Enter accepts a selected suggestion or opens the prefilled form. It does not save. Repayments use the existing allocation UI and extra-balance warning. Missing details and unsupported phrases should fall back to clarification or Manual.

Learning is recalculated from the active Book. Two or more eligible expenses with the same normalized description can suggest category and account when at least 80% of up to ten recent examples agree. Imports and archives are excluded. Explicit account selections win. Undo, restore and sync change the evidence. There is no prompt archive, additional collection, custom alias editor or training job.

### Cloudflare setup

The local parser works without any configuration. For optional online help set server-only CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_AI_TOKEN with Workers AI inference access in Vercel alongside the existing MONGODB_URI. Redeploy after changing environment variables. Never paste secrets in chat, commit them or use NEXT_PUBLIC. The default model is @cf/meta/llama-3.1-8b-instruct-fp8-fast. Check model availability and quotas before rollout.

Sign in with a test ledger. Try an unfamiliar phrase such as “Nayab 450 Card” without prior history. Open Try online help, inspect the exact text and explicitly send. Known names and accounts are replaced where recognized. Unrecognized details can remain. The server accepts only a type and category from the provider. Amounts, identities and allocations stay under local control. The server limits requests to 12 per signed-in owner per ten minutes and 800 globally per UTC day. These are request limits, not a pricing guarantee. On network failure, invalid output or quota exhaustion, use manual entry.

### Verification for the next session

1. Use Node 26. Run npm test, npm run language:test and node scripts/evaluate-language.mjs --blind. Append --detail to the evaluation script for sample failures. Avoid dumping the JSONL files into chat.
2. Run npm run build for production assets and the service worker. Run npm run test:cloud with disposable MongoDB. This suite stubs Cloudflare in the test process. Run node tests/quick.mjs against a running preview, using LEDGERS_TEST_URL to override the default port 3001. Use a fresh browser profile for automated tests. Do not clear the user's existing site data.
3. Test new phrases in English, mixed text and Roman Urdu with independently written examples. Prioritize negation, direction flips, unknown participants, mixed currencies, ambiguous dates, bank aliases and quantity versus amount. Check 360px, desktop keyboard, offline, hidden balances and very long names. Inspect Edit text, Undo and sign-out. Verify live provider behavior separately with synthetic text only after configuration.
4. The supplied 300-row blind set is now regression data. Its first evaluation matched 95/180 draftable cases. Failure examples were then reviewed and rules corrected. The current regression results are 717/720 development drafts and 155/180 harder drafts. The other 28 requested clarification. Among the remaining 600 cases, 22 overpayments open explicit review and the rest produce no direct draft. These results exclude online help. Use fresh wording for independent accuracy claims.

### Remaining polish

Focus on genuine new examples, contextual negation, compound number words, unusual date phrases, missed names in split bills and personal shortcuts. The form still controls saving and Manual starts a blank transaction. Multi-entry support and custom alias sync remain future work. Include new regression tests with parser changes.
