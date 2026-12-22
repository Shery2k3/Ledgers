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

## Review accounts locally

After `npm run build`, use `npm run review` to serve http://127.0.0.1:3002 with a disposable loopback MongoDB instance. The first run downloads a MongoDB binary. Use sample data and throwaway credentials only. The preview database disappears on shutdown. Browser storage may persist. This address is independent of both port 3001 and the deployed site.

Run `npm run test:cloud` after a build for the temporary MongoDB and Chrome integration checks. No production URI is needed. Use `npm test` for calculation tests.

## Vercel and Atlas

1. Use a dedicated Atlas database user with readWrite only on the ledgers database. Replace any credentials previously shared. Use the Atlas driver connection string with a URL-encoded password and the appropriate authentication source. The API selects ledgers explicitly. Allow only trusted server egress addresses in Atlas Network Access. See [Vercel static egress](https://vercel.com/docs/networking/static-ips) for available options.
2. Add MONGODB_URI as a sensitive server environment variable in the Vercel project for Production. Use an independent database for development or preview deployments. Keep credentials out of Git and client-side variables. No OAuth provider or signing secret is required.
3. Deploy the full Next.js application with npm run build. Keep the same HTTPS origin. A static folder alone does not include /api/cloud. Let the new app download online. See the update instructions below. Verify a throwaway account before moving financial records.

## Preserve existing data

On the device and origin that currently show your latest edits, download and verify an encrypted backup first. Do not reset or repeat the CSV import. Open Settings → Sign in or create account. Check the entry count and available balance, choose Link this device ledger to an empty account, and confirm the email. Linking verifies the encrypted local copy in a transaction before retiring the guest copy. The current ledger uploads on sync. The previous local snapshots remain on that device. If the destination already has cloud data, linking stops. Do not link a second device. Sign in there normally and compare records after the first device shows Synced.

An unlinked local ledger is separate and visible to anyone with access to that browser profile. On shared devices use a dedicated browser profile. Sign out when finished. Account caches are encrypted per user and the last signed-in account can unlock offline with its password. Explicit online sign-out revokes the server session and removes the offline unlock record. Offline edits upload when connected while the app is open. Conflicting edits require choosing one full ledger. Download a backup before resolving them. Restoring or resetting a synced ledger affects the whole account. Cloud backups survive reset.

The server uses salted scrypt password hashes, expiring opaque sessions in HttpOnly cookies, request-origin checks and per-account ownership checks. A session lasts 30 days. Email is a login identifier only. Email verification, device management and end-to-end encryption are not included. The app server and database administrators can read synced ledgers. Maximum serialized ledger size is 1.8 MB. Five server-side snapshots are retained per owner in the same database. Keep separate encrypted downloads for disaster recovery.

## Phone installation

Use the full HTTPS deployment above for sign-in. For device-only operation, `node scripts/site.mjs` after a production build creates a static app folder. Never publish personal exports or backups.

On Android open the HTTPS site in Chrome, then use Add to Home screen and Install. On iPhone use Safari, Share, Add to Home Screen and Open as Web App. Open the installed app while connected and check Settings for Ready offline. Test reopening in airplane mode.

For account recovery, sign in online and open Settings → Account & sync → Password recovery. Enter the current password and store the generated one-time code privately. Generating a replacement invalidates the previous code. Use Forgot password on the login form with your email, code and a new password, then sign in and generate a fresh code. No email is sent. Without a previously saved code, forgotten passwords cannot be reset this way. Resetting invalidates existing cloud sessions and preserves the ledger, backups and device encryption key. Offline copies and Quick open may still work on trusted devices until those devices reconnect or are signed out. Downloaded backup passwords are separate.

On a private device, enable **Settings → Quick open** after the first sync. This saves a non-exportable decryption key in IndexedDB alongside the encrypted cache. Anyone using that browser profile can open the last saved ledger without a password. The app checks the local expiry at launch and verifies the account during background sync. An offline device cannot detect remote session revocation until it reconnects. Turning off Quick open removes the saved key. Sign-out clears both quick and password-based offline access. Enable it again after signing in to a new session.

## Backup and restore

Settings → Backup & restore lets you download a JSON file. A password enables AES-GCM encryption. Save that password separately. Without a password, the file is readable by anyone with access. Transfer the file privately and preview it inside the installed app before replacing the ledger. Legacy JSON exports work too. Restoring replaces all records and saves the previous state locally. The latest ten snapshots include manual copies, pre-restore copies and a daily copy before the first edit of an existing ledger. Settings → Account & sync provides manual cloud sync, backups and restores for signed-in accounts.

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

Read-only amounts round to the nearest rupee by default. Enable **Settings > Show paisa** for two decimal places. This preference applies to the current account or guest ledger on this device. Editors, backups, synced records and statements retain paisa precision in either mode. Imported Social entries map to Tea on load and import, while manual Social entries keep their category.

In Activity, filter by Imported or Archived, open an entry and select Edit. The original CSV row remains available for reference. A correction preserves the original import method. Archived rows stay outside personal reports until explicitly reclassified. Shared bills cannot be edited below amounts already settled. Editing a payment reapplies its amount to the selected debts oldest first.

Analytics shows period totals and an interactive trend. The trend category selector scopes the chart and highlights. The category distribution below always shows the whole period. Comparisons use the immediately preceding equal number of days, using elapsed days for a period still in progress.

Amounts use integer paisa. Available cash equals account openings plus cash movements, including both sides of transfers. A shared bill records the full payment, personal share and individual amounts due. Friend paid records your personal share and a payable. Settlements allocate to selected items oldest first. Delete a linked repayment before changing the underlying share.

## Installed app updates

The first upgrade from the older app activates the new service worker after all assets are cached. An open window keeps running until its next reload or launch. In v1.1.0 and later the app checks on launch, resume, reconnect and hourly while visible. Choose Update now when the banner appears, or Later and return to Settings. Only the window requesting an update reloads. Save drafts first. Another open window can refresh when ready. The update replaces app assets only. Saved local ledgers, encrypted caches, pending edits and backups stay in IndexedDB. Never uninstall or clear site data to update.

## Transaction exports

On Overview, choose Export. Choose a preset or custom dates. Both dates are inclusive. PDFs group entries by month, list archived imports separately and show signed cash changes alongside full amounts. Filter by account, spending or income. Archive rows are opt-in. Turn off descriptions to omit entry titles. Account and category names can still appear. Both PDF and CSV downloads are unencrypted and include exact amounts. The full amount differs from personal spending for shared bills. Transfers affect cash only when a single account is selected. CSV includes separate signed cash and net receivable changes. These files are for reporting, not restoration.

## Personal statements

Open People, select a person and choose Export PDF. Outstanding only lists remaining amounts. Include history adds original shares, repayments and offsets, with matching archived imports in a separate section. Their view is the default for sharing. In this view, the PDF addresses the selected person as "you". Choose My view for your own records. Both show exact PKR amounts, including paisa. On a shared bill it shows only that person’s share.

The download is created on the device and is unencrypted. Review descriptions and any archived notes before sharing. Hiding amounts on screen does not redact the PDF.

## Releases

Use `npm version patch --no-git-tag-version` (or minor/major) and prepend a dated entry to `app/releases.json`. Keep previously published entries intact. Run `npm test` before building. Release notes appear once per version per browser storage area, including on the first launch. Settings → What’s new lists all bundled versions offline, grouped by major and minor version. Visit `/#whats-new` for the current update only.

On the first cloud API request with `MONGODB_URI` configured, the server publishes bundled releases to `ledgers.changelogs` after responding. Each version is the document ID. Inserts are idempotent and never replace past releases. Failed publication retries on a subsequent request. Notes contain no user records. Static builds use the bundled changelog only.

## Checks

Run `npm test` for calculation and import tests. With the preview running and Chrome installed, run `node tests/browser.mjs` for a disposable browser smoke test. An optional argument with the path to the original 73-row sample enables its migration assertions. The test stores only empty-state screenshots under .next. Keep financial exports outside Git.

