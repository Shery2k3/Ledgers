# Ledgers v2.0 Hybrid Quick Add testing

The independent checks used newly written English, Roman Urdu and mixed-language sentences, plus the three requested examples. I wrote the examples before running the supplied corpora as regression checks. Parser tests use a fixed local clock and synthetic people, accounts and debts. Browser tests use a disposable Chrome profile.

## Requested examples

| Input | Verified outcome |
| --- | --- |
| KFC burger khaya 1000 10 Dec 11pm | Rs 1,000 Food expense titled “KFC burger” on the most recent 10 December at 11:00 PM. The date and time stay out of the amount. |
| Arsal and mene briyani khayi 900 kal 9 baje | Offers 9:00 AM and 9:00 PM for yesterday. After choosing a time and resolving Arsal, review shows a Rs 900 bill paid by Me, with Rs 450 for each person and Rs 450 owed. |
| Arsal wasay and mene dinner kia 4000 | Prompts for Wasay when only Arsal is present. With both confirmed, Me pays Rs 4,000. The shares are Rs 1,333.34 for Me and Rs 1,333.33 each for Arsal and Wasay. The two debts total Rs 2,666.66. |

## Findings and regression coverage

| Area | Examples and results |
| --- | --- |
| Clock and calendar | “Paid 860.75 for noodles on December 10 at 11 pm” accepts the English date order. “Chai pi 120 raat 12 baje” uses midnight on the transaction date. A bare “yesterday at 9” offers AM and PM. Contradictory day parts, invalid times, same-day future times and slash dates require clarification. |
| Shared participants | “Dinner 900 split with Arsal and Hira yesterday” and “Split lunch with Arsal, Daniyal and Wasay for 2400” identify the unrecognized participant even before another name, an amount or a date. “Split brunch 620.45 with Zoya Iqbal and Arsal yesterday” resolves the full name. Third-party payers and splits excluding the speaker go to Manual. Split review shows fractional paisa-derived shares at two decimals even when the overview rounds balances. |
| Financial amounts | “KFC 2 burgers for PKR 1,245.05” keeps the quantity out of the price. “Bijli ka bill 12.35k JazzCash se diya” is Rs 12,350 from JazzCash. Signed amounts, mixed currencies, ranges, fractions and unsupported compound words such as “fifteen hundred and twenty” require an exact PKR amount. A declined payment produces no draft. |
| Debt direction | “Arsal paid 560 back to me” and “maine Arsal se 440 wapis liye” settle debt owed to Me. “Wasay ne mujh se 320 wapas liye” settles debt Me owes. “Arsal ko 380 wapis liye” prompts for direction. A loan between another person and an unspecified recipient does not draft. Open debt and overpayment still use the existing repayment form. |
| Accounts and spelling | “Moved 850 to Cash from Naya Pay” debits Naya Pay and credits Cash. Two explicit sources or destinations require clarification. “Tea 250 via Bank Alfalah” asks for an existing account when Bank Alfalah is absent. “Jaszcash” suggests JazzCash. Correcting “Arsl” in a split preserves the other participant already confirmed for that draft. |
| Personalization | Two matching “Blue Lantern” expenses can suggest the learned category and account. An explicit Cash account wins. A different description such as “Blue Lantern parking” cannot inherit the shortcut by substring. Conflicting, imported, archived and undone examples do not supply enough evidence. |
| Mobile and keyboard | Chrome at 360 px exercises amount and date review, long names, explicit saves and Undo. Arrow Down and Enter accept a spelling suggestion. The desktop check covers Manual fallback. The overview’s Hide balances control still works and the Quick Add review shows the amount being entered. |

## Remaining limits

Quick Add assumes the speaker paid for supported shared bills. Use Manual for custom shares, unclear payers, and names that need a multiword entry. Compound number words that cannot be interpreted exactly require digits. The app still requires a separate Save or Record payment action. The visual design remains in the existing dialog and review components. This pass is limited to v2.0.

## Test results

| Check | Result |
| --- | --- |
| Node 26.15.0, npm test | 36 passed, including five new Quick Add regression groups. |
| npm run language:test and the supplied harder regression set | Language index check passed. Development matched 717/720 draftable rows and the harder set matched 155/180, equal to the starting baseline. The other 28 draftable rows requested clarification. Across both sets, 22 flagged repayments opened the expected overpayment review. |
| npm run build | Passed with Next.js 16.5.2, including TypeScript and service-worker generation. |
| Chrome Playwright with the production build | Passed at 360 px and desktop width. After the service worker took control, the test disconnected the network, reloaded, then reviewed and recorded a repayment, reviewed and saved a split, and verified Undo and learning from local history. |
| npm run test:cloud | Passed with a disposable MongoDB and mocked Cloudflare. Covered opt-in classification, local amounts, account masking, sign-out, offline PWA use and subsequent sync. Live Cloudflare was outside this run. |
| Codex live preview | Left open on the unsaved Rs 4,000 split review, showing the three exact shares and Rs 2,666.66 owed. |
