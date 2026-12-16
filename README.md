# Ledgers

Local personal finance and shared expenses. Built with Next.js, React, TypeScript, Dexie and Papa Parse. Use Node 26 and npm.

## Run locally

```sh
npm ci
npm run dev -- -H 127.0.0.1 -p 3001
```

For a production preview, stop the development server first.

```sh
npm run build -- --webpack
npm start -- -H 127.0.0.1 -p 3001
```

Open http://127.0.0.1:3001 in a regular browser profile. IndexedDB belongs to the exact origin and profile. Changing the hostname, port, protocol, browser or device opens a separate ledger. Clearing site data deletes the ledger. Settings can download a plaintext JSON snapshot. Keep it private. Restore, offline page caching and remote sync are future work.

## One-time migration

Use a fresh ledger on your intended long-term device and origin. Avoid recording the same purchases in both systems. The importer flags repeats within the selected file only. Use the final MyMoney export with TIME, TYPE, AMOUNT, CATEGORY, ACCOUNT and NOTES. Times are local wall times. Invalid CSV quoting or incompatible headers require a corrected file.

1. Choose Import MyMoney CSV and review each account. Debt-prefixed accounts default to Archive. Check Household and mixed personal bills manually.
2. Resolve flagged rows by editing, explicitly accepting duplicate records or skipping. Personal rows affect spending or income history. Archive rows remain searchable without changing analytics or balances.
3. Enter current account balances and the two actual outstanding amounts. Clear both name and amount to omit a person. Add any other balances later using Opening debt or I owe.
4. Confirm once. Undo is available until another save, dismissal or reload. After import the setup option disappears for this ledger.

## Accounting

Amounts use integer paisa. Available cash equals account openings plus cash movements, including both sides of transfers. Imported history has no cash movement. A shared bill records the full payment, personal share and individual amounts due. Friend paid records your personal share and a payable. Settlements allocate to selected items oldest first. Delete a linked repayment before changing the underlying share.

## Checks

Run `npm test` for calculation and import tests. With the preview running and Chrome installed, run `node tests/browser.mjs` for a disposable browser smoke test. An optional argument with the path to the original 73-row sample enables its migration assertions. The test stores only empty-state screenshots under .next. Keep financial exports outside Git.

