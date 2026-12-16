# Ledgers

Local personal finance and shared expenses. Built with Next.js, React, TypeScript, Dexie and Papa Parse. Use Node 26 and npm.

## Run locally

```sh
npm ci
npm run dev -- -H 127.0.0.1 -p 3001
```

For a production preview, stop the development server first.

```sh
npm run build
npm start -- -H 127.0.0.1 -p 3001
```

Open http://127.0.0.1:3001 in a regular browser profile. IndexedDB belongs to the exact origin and profile. Changing the hostname, port, protocol, browser or device opens a separate ledger. Clearing site data deletes the ledger and local snapshots. Use a separate port for development to avoid a production service worker serving cached resources.

## Phone installation

Run `npm run build` to generate the production worker, then `node scripts/site.mjs` for a static deployment folder. Host only the printed folder at the root of a dedicated HTTPS origin. Keep that address stable across releases. No server database or login is required. Never publish personal exports or backups. For a new release, redeploy the new folder to the same site, then close all open Ledgers windows and reopen online.

On Android open the HTTPS site in Chrome, then use Add to Home screen and Install. On iPhone use Safari, Share, Add to Home Screen and Open as Web App. Open the installed app while connected and check Settings for Ready offline. Test reopening in airplane mode.

## Backup and restore

Settings → Backup & restore lets you download a JSON file. A password enables AES-GCM encryption. Save that password separately. Without a password, the file is readable by anyone with access. Transfer the file privately and preview it inside the installed app before replacing the ledger. Legacy JSON exports work too. Restoring replaces all records and saves the previous state locally. The latest ten snapshots include manual copies, pre-restore copies and a daily copy before the first edit of an existing ledger. These are independent of downloads. There is no automatic cross-device sync. Use one primary device to avoid divergent records.

Run `node tests/device.mjs` against the production preview, or `node tests/site.mjs` against the generated static folder. Both run in temporary Chrome profiles.

## One-time migration

Use a fresh ledger on your intended long-term device and origin. Avoid recording the same purchases in both systems. The importer flags repeats within the selected file only. Use the final MyMoney export with TIME, TYPE, AMOUNT, CATEGORY, ACCOUNT and NOTES. Times are local wall times. Invalid CSV quoting or incompatible headers require a corrected file.

1. Choose Import MyMoney CSV and review the balance method and each account. Opening Balance or Balance Adjustment selects reconciled mode automatically. In this mode all signed rows, including archived debts, post once to the chosen bank account. Check the preview against your bank. In history-only mode imported rows do not change cash. Debt-prefixed accounts default to Archive for personal reporting. Check Household and mixed personal bills manually.
2. Resolve flagged rows by editing, explicitly accepting duplicate records or skipping. Personal rows affect spending or income history. Archive rows remain searchable without changing analytics or balances.
3. Enter account balances only in history-only mode. Enter the two actual outstanding debts separately or leave amounts blank. Add any other balances later using Opening debt or I owe.
4. Confirm once. Undo is available until another save, dismissal or reload. After import the setup option disappears for this ledger.

Transportation imports as Fuel. Opening Balance and Balance Adjustment are visible in cash flow for reconciled imports and excluded from spending and income. Project Income contributes to total income separately from category percentages.

To start again, download a portable backup before using Settings → Reset data. Confirmation clears the ledger and local snapshots, then restores the setup option.

## Accounting

Read-only amounts round to the nearest rupee. Editors and backups retain paisa precision. Imported Social entries map to Tea on load and import, while manual Social entries keep their category.

In Activity, filter by Imported or Archived, open an entry and select Edit. The original CSV row remains available for reference. A correction preserves the original import method. Archived rows stay outside personal reports until explicitly reclassified. Shared bills cannot be edited below amounts already settled. Editing a payment reapplies its amount to the selected debts oldest first.

Analytics shows period totals and an interactive trend. The trend category selector scopes the chart and highlights. The category distribution below always shows the whole period. Comparisons use the immediately preceding equal number of days, using elapsed days for a period still in progress.

Amounts use integer paisa. Available cash equals account openings plus cash movements, including both sides of transfers. A shared bill records the full payment, personal share and individual amounts due. Friend paid records your personal share and a payable. Settlements allocate to selected items oldest first. Delete a linked repayment before changing the underlying share.

## Checks

Run `npm test` for calculation and import tests. With the preview running and Chrome installed, run `node tests/browser.mjs` for a disposable browser smoke test. An optional argument with the path to the original 73-row sample enables its migration assertions. The test stores only empty-state screenshots under .next. Keep financial exports outside Git.

