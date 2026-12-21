import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  page.setDefaultTimeout(4500);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const shot = (name) => page.screenshot({ path: ".next/" + name + ".png" });
  await page.goto(process.env.LEDGERS_TEST_URL || "http://127.0.0.1:3001");
  await page.getByRole("button", { name: "Got it", exact: true }).click();
  await page.getByText("Available balance").waitFor();
  await shot("home-ux");
  await click("Add transaction");
  await shot("entry-ux");
  await page.getByLabel("Amount (PKR)").fill("750");
  await click("Today");
  await shot("date-ux");
  await click("Yesterday");
  await click("Yesterday");
  await page.getByLabel("Year", { exact: true }).selectOption("2024");
  await page.getByLabel("Month", { exact: true }).selectOption("1");
  await click("29 Feb 2024");
  await page.locator(".whenButtons button").last().click();
  await click(":45");
  assert.equal(await page.getByLabel("Minute", { exact: true }).inputValue(), "45");
  await shot("time-ux");
  await page.getByLabel("Hour").fill("12");
  await page.getByLabel("Minute", { exact: true }).fill("07");
  await click("AM");
  await click("Done");
  await click("Save transaction");
  await page.locator("dialog").waitFor({ state: "hidden" });
  await page.getByText("29 Feb 2024", { exact: false }).first().click();
  await page.getByText(/2024-02-29 00:07/).waitFor();
  await click("Close");
  for (const width of [320, 360, 430, 768, 844, 1024, 1280]) {
    await page.setViewportSize({ width, height: 780 });
    await click("Add transaction");
    await click("More");
    await page.getByRole("button", { name: /Friend paid/ }).click();
    await click("Shared");
    await click("Today");
    const issues = await page
      .locator(
        "nav button,.quickActions button, dialog button, dialog, .kindBar",
      )
      .evaluateAll((nodes) =>
        nodes
          .filter((n) => n.scrollWidth > n.clientWidth + 1)
          .map((n) => n.textContent.slice(0, 40)),
      );
    assert.deepEqual(issues, [], String(width));
    await click("Close");
  }
  console.log(
    "Date shortcuts, leap day, midnight and responsive controls passed",
  );
} finally {
  await browser.close();
}
