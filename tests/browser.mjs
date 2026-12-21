import { chromium } from "playwright";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(6000);
  page.on("pageerror", (err) => console.error(err));
  page.on("dialog", (d) => {
    if (d.type() !== "confirm") console.error(d.message());
    d.accept();
  });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const fill = (s, n) => page.getByLabel(s).fill(n);
  await page.goto(process.env.LEDGERS_TEST_URL || "http://127.0.0.1:3001");
  await page.getByRole("button", { name: "Got it", exact: true }).click();
  await page.getByText("Available balance").waitFor();
  await page.screenshot({ path: ".next/mobile.png", fullPage: true });
  await click("Settings");
  await page.getByRole("button", { name: /What’s new/ }).click();
  await click("Got it");
  await page.evaluate(() =>
    localStorage.setItem("ledgers-last-release", "0.9.0"),
  );
  await page.reload();
  await page.getByRole("heading", { name: "What’s new" }).waitFor();
  await page.screenshot({
    path: ".next/release-mobile.png",
    animations: "disabled",
  });
  await click("Got it");
  await page.reload();
  await page.getByText("Available balance").waitFor();
  await page.locator("dialog").waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: ".next/desktop.png" });
  await click("Split a bill");
  await fill("Amount per person", "500");
  await page.getByPlaceholder("New person").fill("Tester");
  await click("Add");
  await click("Save transaction");
  await page.locator("dialog").waitFor({ state: "hidden" });
  await click("People");
  await page.getByRole("button", { name: /Tester/ }).click();
  await click("Settle");
  assert.equal(
    await page
      .getByRole("combobox", { name: "Account", exact: true })
      .inputValue(),
    "Card",
  );
  await fill("Amount", "200");
  await click("Record payment");
  await page
    .locator(".personDetail .netAmount")
    .filter({ hasText: "Rs 300" })
    .waitFor();
  for (const history of [false, true]) {
    await click("Export PDF");
    assert.ok(await page.getByLabel(/Outstanding only/).isChecked());
    assert.equal(
      await page
        .getByRole("button", { name: "Their view" })
        .getAttribute("aria-pressed"),
      "true",
    );
    if (history) {
      await click("My view");
      await page.getByLabel(/Include history/).check();
    }
    const pending = page.waitForEvent("download");
    await click("Download PDF");
    const file = await pending;
    assert.match(
      file.suggestedFilename(),
      history ? /Tester-history-mine/ : /Tester-outstanding-recipient/,
    );
    const bytes = await (await file.createReadStream()).toArray();
    assert.equal(
      (await PDFDocument.load(Buffer.concat(bytes))).getPageCount(),
      1,
    );
  }
  await click("History");
  await page.getByRole("button", { name: /Tester paid you/ }).click();
  await click("Edit");
  await fill("Amount", "240");
  await click("Save changes");
  await page
    .locator(".personDetail .netAmount")
    .filter({ hasText: "Rs 260" })
    .waitFor();
  await page.getByRole("button", { name: /Food.*They owed/ }).click();
  await click("Edit");
  await page.getByLabel("Tester", { exact: true }).fill("100");
  await click("Save transaction");
  await page.locator("dialog").getByRole("alert").waitFor();
  await page.getByLabel("Tester", { exact: true }).fill("540");
  await click("Save transaction");
  await page
    .locator(".personDetail .netAmount")
    .filter({ hasText: "Rs 300" })
    .waitFor();
  await page.reload();
  await page.getByText("−Rs 800").first().waitFor();
  console.log("Shared expense, partial repayment and reload passed");
  await click("Analytics");
  const total = page.locator(".breakdown h3 + strong");
  await click("All time");
  assert.equal(await total.innerText(), "Rs 500");
  await click("Total paid");
  assert.equal(await total.innerText(), "Rs 1,040");
  await click("Accounts");
  await click("Food");
  await page.getByTitle("Coffee", { exact: true }).click();
  await click("Color #ff7579");
  await click("Save");
  await page.locator("dialog").waitFor({ state: "hidden" });
  await page.reload();
  await page.locator(".badge .lucide-coffee").first().waitFor();
  assert.match(
    await page.locator(".badge").first().getAttribute("style"),
    /255, 117, 121/,
  );
  console.log("Category styles and split analytics passed");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: /Import MyMoney CSV/ }).click();
  const good =
    '"Oct 02, 2026 2:55 AM","(-) Expense","50","Food","Cash","Lunch"';
  await page.locator("input[type=file]").setInputFiles({
    name: "exceptions.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      [
        "TIME,TYPE,AMOUNT,CATEGORY,ACCOUNT,NOTES",
        good,
        good,
        good.replace("50", "bad"),
      ].join("\n"),
    ),
  });
  await page.getByText("1 ready · 2 flagged · 0 skipped").waitFor();
  await page.getByLabel("Show exceptions only").check();
  await page.getByRole("button", { name: "Skip" }).first().click();
  await click("#3 Edit");
  await page.locator("article").getByLabel("Amount").fill("70");
  await page.getByText("2 ready · 0 flagged · 1 skipped").waitFor();
  await click("Import 2 rows");
  await page.getByText("Migration complete").waitFor();
  await click("Undo");
  console.log("Mobile exception correction, skip and undo passed");
  if (process.argv[2]) {
    await page.getByRole("button", { name: /Import MyMoney CSV/ }).click();
    await page.locator("input[type=file]").setInputFiles(process.argv[2]);
    await page.getByText("73 ready · 0 flagged · 0 skipped").waitFor();
    await fill("Cash", "3000");
    await page.getByLabel("Amount", { exact: true }).first().fill("1200");
    await page.getByLabel("Amount", { exact: true }).last().fill("600");
    await click("Import 73 rows");
    await page.getByText("Migration complete").waitFor();
    await page.reload();
    await page.getByText("Rs 3,000", { exact: true }).first().waitFor();
    assert.match(await page.locator(".metrics").innerText(), /Rs 2,100/);
    assert.match(await page.locator("h2").innerText(), /Rs 3,000/);
    assert.equal(await page.getByText("Import MyMoney CSV").count(), 0);
    console.log("CSV migration, balances and one-time setup passed");
    await click("Analytics");
    await click("All time");
    assert.equal(await total.innerText(), "Rs 33,638");
    await page.screenshot({ path: ".next/report.png" });
    await page.locator(".breakdown section button").first().click();
    await page.locator(".transactions button").first().click();
    await click("Close");
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.screenshot({ path: ".next/report-wide.png" });
    console.log("Imported spending and category drill-down passed");
  }
} finally {
  await browser.close();
}
