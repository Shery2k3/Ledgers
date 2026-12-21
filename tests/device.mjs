import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
const url = process.argv[2] || "http://127.0.0.1:3001/";
try {
  let context = await browser.newContext({
    viewport: { width: 360, height: 800 },
    isMobile: true,
    hasTouch: true,
  });
  let page = await context.newPage();
  const click = (s) =>
    page.getByRole("button", { name: s, exact: true }).click({ timeout: 5000 });
  async function load() {
    page.setDefaultTimeout(8000);
    page.on("pageerror", console.error);
    page.on("dialog", (d) => d.accept());
    page.on("response", (r) => {
      if (r.status() >= 400) console.error(r.url(), r.status());
    });
    await page.goto(url);
    await page.getByRole("button", { name: "Got it", exact: true }).click();
    await click("Settings");
    await page.getByText("Ready offline").waitFor();
    await click("Close");
  }
  async function backups() {
    await click("Settings");
    await click("Backup & restore");
  }
  await load();
  for (const width of [320, 360, 390, 430]) {
    await page.setViewportSize({ width, height: 800 });
    for (const tab of [
      "Overview",
      "Activity",
      "People",
      "Accounts",
      "Analytics",
    ]) {
      await click(tab);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
        tab + " overflows at " + width,
      );
    }
  }
  await context.setOffline(true);
  await page.reload();
  await click("Add transaction");
  await page.getByLabel("Amount (PKR)").fill("782");
  await click("Save transaction");
  await page.locator("dialog").waitFor({ state: "hidden" });
  await page.reload();
  await page.getByText("−Rs 782").first().waitFor();
  for (const format of ["PDF", "CSV"]) {
    await click("Export");
    await page
      .getByRole("combobox", { name: "Period" })
      .selectOption("All time");
    await page.getByRole("button", { name: new RegExp("^" + format) }).click();
    assert.ok(
      await page
        .locator(".exportForm")
        .evaluate((form) => form.scrollWidth <= form.clientWidth),
    );
    if (format === "PDF")
      await page.screenshot({
        path: ".next/transaction-export.png",
        animations: "disabled",
      });
    const pending = page.waitForEvent("download");
    await click("Download " + format);
    const file = await pending;
    assert.ok(file.suggestedFilename().endsWith("." + format.toLowerCase()));
    const bytes = Buffer.concat(
      await (await file.createReadStream()).toArray(),
    );
    if (format === "CSV") assert.match(bytes.toString(), /-782.00/);
    else assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  }
  console.log(
    "Responsive widths and offline reload, entry and persistence passed",
  );
  await backups();
  await click("Save local copy");
  await page.getByText(/Latest · Manual/).waitFor();
  await page.getByLabel("Password (optional)").fill("test-secret");

  const downloaded = page.waitForEvent("download");
  await click("Download encrypted backup");
  const path = await (await downloaded).path();
  context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
  });
  page = await context.newPage();
  await load();
  await backups();
  await page.locator("input[type=file]").setInputFiles(path);
  await click("Preview backup");
  await page.getByRole("alert").waitFor();
  await page.getByLabel("Password (optional)").fill("test-secret");
  await click("Preview backup");
  await click("Replace ledger");
  await page.getByText("−Rs 782").first().waitFor();
  await backups();
  await page.getByText(/Latest · Before restore/).click();
  await click("Replace ledger");
  await page.getByText("No transactions yet").waitFor();
  console.log(
    "Offline encrypted download, wrong password rejection, fresh profile restore and rollback passed",
  );
} finally {
  await browser.close();
}
