import assert from "node:assert/strict";
import { chromium } from "playwright";
import { pack, unpack } from "../app/backup.ts";
import { balance } from "../app/ledger.ts";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 },
    isMobile: true,
    hasTouch: true,
  });
  page.setDefaultTimeout(8000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const combo = (name) => page.getByRole("combobox", { name, exact: true });
  const amount = page.getByLabel("Amount (PKR)");
  const fee = page.getByLabel("Transfer fee (optional)");
  const save = async () => {
    await click("Save transaction");
    await page.locator("dialog[open]").waitFor({ state: "hidden" });
  };
  const rows = page.getByRole("button", { name: /ATM withdrawal/ });
  const snapshot = () =>
    page.evaluate(async () => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open("Ledgers");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        return await new Promise((resolve, reject) => {
          const request = db
            .transaction("books")
            .objectStore("books")
            .get("main");
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      } finally {
        db.close();
      }
    });
  const fits = async () =>
    assert.ok(
      await page
        .locator("dialog[open]")
        .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
    );
  await page.goto(process.env.LEDGERS_TEST_URL || "http://127.0.0.1:3001");
  await click("Got it");
  await click("Add transaction");
  await click("More");
  await page.getByRole("button", { name: /Withdraw cash/ }).click();
  assert.equal(await combo("From").inputValue(), "Card");
  assert.equal(await combo("To").inputValue(), "Cash");
  await click("Calculator");
  for (const key of ["5", "0", "0", "0", "×", "2"]) await click(key);
  await fits();
  await click("Use Rs 10000.00");
  assert.equal(await amount.inputValue(), "10000.00");
  await fee.fill("23.45");
  await page.getByText(/Card pays Rs 10,023.45/).waitFor();
  await fits();
  await save();
  const beforeRepeat = await snapshot();
  await rows.first().click();
  await page.getByText("Cash received Rs 10,000.00").waitFor();
  await click("Repeat");
  assert.equal(await fee.inputValue(), "23.45");
  await click("Close");
  await click("Repeat");
  await amount.fill("2000");
  await save();
  assert.equal(await rows.count(), 2);
  const restored = await unpack(await pack(await snapshot(), ""), "");
  assert.equal(restored.revision, beforeRepeat.revision + 1);
  assert.notEqual(restored.entries[0].id, restored.entries[1].id);
  assert.equal(balance(restored, "Cash"), 1200000);
  assert.equal(balance(restored, "Card"), -1204690);
  await click("Undo");
  await rows.nth(1).waitFor({ state: "hidden" });
  assert.deepEqual((await snapshot()).entries, beforeRepeat.entries);
  await rows.first().click();
  await click("Edit");
  assert.equal(await amount.inputValue(), "10000");
  await fee.fill("");
  await save();
  await rows.first().click();
  assert.equal(await page.getByText(/Transfer fee/).count(), 0);
  await click("Close");
  await click("Accounts");
  await page.getByLabel(/Use last account/).check();
  await click("Overview");
  await click("Add transaction");
  await combo("Account").selectOption("Cash");
  await amount.fill("500");
  await save();
  if (await page.evaluate(() => !!navigator.serviceWorker.controller)) {
    await page.context().setOffline(true);
  }
  await page.reload();
  await click("Add transaction");
  assert.equal(await combo("Account").inputValue(), "Cash");
  await click("Income");
  assert.equal(await combo("Account").inputValue(), "Card");
  await click("Expense");
  assert.equal(await combo("Account").inputValue(), "Cash");
  await click("Close");
  await page.setViewportSize({ width: 1280, height: 900 });
  await rows.first().click();
  await click("Repeat");
  await click("Calculator");
  await page.getByLabel("Calculation").fill("1000/3");
  await page.keyboard.press("Enter");
  assert.equal(await amount.inputValue(), "333.33");
  await fits();
  console.log(
    "Convenience checks passed, offline:",
    await page.evaluate(() => !navigator.onLine),
  );
} finally {
  await browser.close();
}
