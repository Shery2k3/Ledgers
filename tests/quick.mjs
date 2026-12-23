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
  await click("Hide balances");
  await button("Show balances").waitFor();
  await shot("overview");
  await click("Quick Add");
  await query.waitFor();
  await shot("quick");
  await button("X ko 1000 udhar diye").waitFor();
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
  if (process.env.LEDGERS_TEST_OFFLINE_RELOAD)
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.context().setOffline(true);
  if (process.env.LEDGERS_TEST_OFFLINE_RELOAD) await page.reload();
  await start("Arsl");
  await query.press("ArrowDown");
  await query.press("Enter");
  assert.equal(await query.inputValue(), "Arsal ");
  await query.fill("Arsal paid 560 back to me");
  await click("Review transaction");
  await page.getByText("Arsal · Paid you", { exact: true }).waitFor();
  await click("Record payment");
  await page.locator("dialog[open]").waitFor({ state: "hidden" });
  await start("KFC 500 chai 120");
  assert.equal(await button("Review transaction").count(), 0);
  await query.fill("arsal and mene burger khaya 1000 each");
  await click("Review transaction");
  assert.equal(await page.getByLabel("Amount per person").inputValue(), "1000");
  await page.getByText(/Total paid Rs 2,000/).waitFor();
  await click("Edit text");
  await query.fill("Arsal and mene briyani khayi 900 kal 9 baje");
  assert.equal(await button("Review transaction").count(), 0);
  await button("9:00 AM").waitFor();
  await click("9:00 PM");
  await page.getByText(/2 people including you/).waitFor();
  await click("Review transaction");
  await button("Yesterday").waitFor();
  await button("9:00 PM").waitFor();
  await page.getByText(/Total paid Rs 900 · Owed Rs 450/).waitFor();
  await click("Edit text");
  await query.fill("Arsal wasay and mene dinner kia 4000");
  assert.equal(await button("Review transaction").count(), 0);
  await click("Add Wasay to this draft");
  const result = page.locator(".quickResult");
  await result.getByText(/3 people including you/).waitFor();
  assert.ok(
    await result.evaluate((node) => node.scrollWidth <= node.clientWidth),
  );
  await click("Review transaction");
  assert.equal(await page.getByLabel("Bill total").inputValue(), "4000");
  await page.getByText(/Total paid Rs 4,000 · Owed Rs 2,666.66/).waitFor();
  await page.getByText("Rs 1,333.34", { exact: true }).waitFor();
  await click("Save transaction");
  await page.locator("dialog[open]").waitFor({ state: "hidden" });
  await click("Undo");
  await start("AlexandriaMontgomeryJohansson and mene chai pi 250");
  await click("Add AlexandriaMontgomeryJohansson to this draft");
  await page.getByText(/2 people including you/).waitFor();
  await shot("long-name");
  assert.ok(
    await result.evaluate((node) => node.scrollWidth <= node.clientWidth),
  );
  await click("Close");
  await start("Dinner 900 split with Arsal and Hira yesterday");
  await button("Add Hira to this draft").waitFor();
  assert.equal(await button("Review transaction").count(), 0);
  await query.fill("Split dinner with Najeeb and Arsl for 901");
  await click("Add Najeeb to this draft");
  await click("Did you mean Arsal?");
  await page.getByText(/Najeeb will be added on save/).waitFor();
  await click("Review transaction");
  await click("Edit text");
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
  for (let index = 0; index < 2; index++) {
    await start("Bought Blue Lantern 730 Card");
    await click("Review transaction");
    await click("Save transaction");
    await page.locator("dialog[open]").waitFor({ state: "hidden" });
  }
  await start("Blue Lantern 745");
  await page.getByText("From past entries", { exact: true }).waitFor();
  await page
    .locator(".quickResult")
    .getByText(/Expense · .* · Card/)
    .waitFor();
  await click("Close");
  await click("Undo");
  await start("Blue Lantern 745");
  assert.equal(await button("Review transaction").count(), 0);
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
