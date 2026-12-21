import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto("http://127.0.0.1:3001");
  await page.getByRole("button", { name: "Got it", exact: true }).click();
  await page.getByRole("button", { name: /Import MyMoney/ }).click();
  const csv = [
    "TIME,TYPE,AMOUNT,CATEGORY,ACCOUNT,NOTES",
    '"Dec 01, 2026 12:00 AM",(+) Income,2500,Opening Balance,Card,Opening',
    '"Dec 05, 2026 1:01 PM",(-) Expense,12.79,Social,Debt E,Late tea',
    '"Dec 09, 2026 1:01 PM",(-) Expense,75.50,Social,Card,Chai',
    '"Dec 11, 2026 1:01 PM",(-) Expense,190.00,Food,Card,Lunch',
    '"Dec 15, 2026 1:01 PM",(-) Expense,110,Food,Card,Snacks',
  ];
  await page.locator("input[type=file]").setInputFiles({
    name: "test.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv.join("\n")),
  });
  await click("Import 5 rows");
  await page.getByText("Migration complete").waitFor();
  assert.equal(await page.locator("h2").innerText(), "Rs 2,112");
  await click("Activity");
  await click("Archived");
  await page.locator(".activityPanel .line").first().click();
  await click("Edit");
  assert.equal(await page.getByLabel("Amount (PKR)").inputValue(), "12.79");
  await page.getByLabel("Amount (PKR)").fill("25.34");
  await page.getByLabel("Description").fill("Corrected tea");
  await click("Save changes");
  await page.getByText("Changes saved").waitFor();
  await click("Undo");
  assert.equal(await page.locator("h2").innerText(), "Rs 2,112");
  await click("Activity");
  await click("Archived");
  await page.locator(".activityPanel .line").first().click();
  await click("Edit");
  await page.getByLabel("Amount (PKR)").fill("25.34");
  await click("Save changes");
  await page.getByText("Changes saved").waitFor();
  await page.reload();
  assert.equal(await page.locator("h2").innerText(), "Rs 2,099");
  await click("Analytics");
  await click("All time");
  await page.locator(".breakdown").getByText("Tea", { exact: true }).waitFor();
  await click("By weekday");
  assert.equal(await page.locator(".bars button").count(), 7);
  await page.getByRole("button", { name: /^Tue Rs 110$/ }).click();
  await page.locator(".point").click();
  await page
    .locator(".timeline .line")
    .getByText(/Snacks/)
    .waitFor();
  await click("By weekday");
  assert.equal(await page.locator(".point").count(), 0);
  await page.locator(".bars button").last().click();
  await page.locator(".point").click();
  await page.locator(".timeline .line").first().click();
  await click("Edit");
  await page.getByLabel("Amount (PKR)").fill("111");
  await click("Save changes");
  await page.getByText("Changes saved").waitFor();
  await page.getByLabel("Dismiss").click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: ".next/insight.png" });
  await page.setViewportSize({ width: 1280, height: 950 });
  await page.screenshot({ path: ".next/insight-lg.png" });
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [320, 360, 390, 430, 768, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    for (const tab of [
      "Overview",
      "Activity",
      "People",
      "Accounts",
      "Analytics",
    ]) {
      await click(tab);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        tab + " " + width,
      );
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    "Edit, Undo, precision, Tea, chart drill-down, phone and reduced motion passed",
  );
} finally {
  await browser.close();
}
