import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 },
    isMobile: true,
    hasTouch: true,
  });
  page.setDefaultTimeout(8500);
  page.setDefaultNavigationTimeout(45000);
  page.on("pageerror", (err) => console.error(err));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const query = page.getByRole("combobox", { name: "What happened?" });
  const start = async (text) => {
    await click("Quick Add");
    await query.fill(text);
  };
  const shot = (name) =>
    page.screenshot({
      path: ".next/qa-" + name + ".png",
      animations: "disabled",
    });
  await page.goto(process.env.LEDGERS_TEST_URL || "http://127.0.0.1:3001");
  await click("Got it");
  await button("Quick Add").waitFor();
  await shot("overview");
  await click("Quick Add");
  await query.waitFor();
  await shot("quick");
  await query.fill("KFC burger khaya 1000 10 Dec 11pm");
  await page
    .locator(".quickResult")
    .getByText(/10 Dec.*11:00 pm/i)
    .waitFor();
  await click("Review transaction");
  assert.equal(await page.getByLabel("Amount (PKR)").inputValue(), "1000");
  await button("11:00 PM").waitFor();
  await click("Edit text");
  await query.fill("had KFC burger 500");
  await click("Review transaction");
  assert.equal(await page.getByLabel("Amount (PKR)").inputValue(), "500");
  assert.equal(
    await page.getByPlaceholder("Optional").inputValue(),
    "KFC burger",
  );
  await click("Save transaction");
  await page
    .getByRole("button", { name: /KFC burger/ })
    .first()
    .waitFor();
  await click("Undo");
  await page.getByText("No transactions yet", { exact: true }).waitFor();
  await start("Arsal ko 1000 udhar diye");
  await click("Add Arsal to this draft");
  await click("Review transaction");
  await page.getByText("Arsal owes you", { exact: true }).waitFor();
  await shot("review");
  await click("Save transaction");
  await page.locator("dialog[open]").waitFor({ state: "hidden" });
  await page.context().setOffline(true);
  await start("Arsl");
  await query.press("ArrowDown");
  await query.press("Enter");
  assert.equal(await query.inputValue(), "Arsal ");
  await query.fill("Arsal ne 500 wapis diye");
  await click("Review transaction");
  await page.getByText("Arsal · Paid you", { exact: true }).waitFor();
  await click("Record payment");
  await page.locator("dialog[open]").waitFor({ state: "hidden" });
  await start("KFC 500 chai 120");
  assert.equal(await button("Review transaction").count(), 0);
  await query.fill("dinner 3000 split with Arsal");
  await click("Review transaction");
  assert.equal(await page.getByLabel("Bill total").inputValue(), "3000");
  await click("Edit text");
  await query.fill("Card to Cash 500 transfer");
  await click("Review transaction");
  assert.equal(
    await page.getByRole("combobox", { name: "To", exact: true }).inputValue(),
    "Cash",
  );
  await click("Close");
  await page.setViewportSize({ width: 1280, height: 900 });
  await start("petrol dalwaya 3k");
  await shot("desktop");
  await click("Manual");
  await page.getByLabel("Amount (PKR)").waitFor();
  console.log("Quick Add phone and desktop checks passed");
} finally {
  await browser.close();
}
