import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  page.setDefaultTimeout(10000);
  page.on("dialog", (d) => d.accept());
  const click = (name) =>
    page.getByRole("button", { name, exact: typeof name === "string" }).click();
  const fill = (label, value) =>
    page.locator("dialog").getByLabel(label).fill(value);
  await page.goto(process.env.LEDGERS_TEST_URL || "http://localhost:3000");
  assert.equal(await page.title(), "Ledgers");
  await click("Got it");
  await click("Split a bill");
  await fill("Amount per person", "145");
  await page.getByPlaceholder("New person").fill("Tester");
  await click("Add");
  await click("Save transaction");
  await click("People");
  await click(/Tester/);
  await click("Settle");
  await fill("Amount", "200");
  await page.getByText("You’ll owe Rs 55 extra").waitFor();
  assert.ok(
    await page
      .locator("dialog")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  await click("Record payment");
  await page.getByText("You owe them", { exact: true }).waitFor();
  assert.equal(await page.locator(".netAmount").innerText(), "Rs 55");
  await click("Edit person");
  assert.equal(await page.getByText("Delete person").count(), 0);
  await fill("Name", "Renamed");
  await click("Save");
  await page.getByRole("heading", { name: "Renamed" }).waitFor();
  await click("Settle all");
  await page.locator("dialog").getByText(/^You pay Rs 55$/).waitFor();
  await click("Confirm settlement");
  await page.getByText("All settled").waitFor();
  assert.equal(await page.locator(".netAmount").innerText(), "Rs 0");
  assert.equal(
    await page.getByRole("button", { name: "Settle all" }).count(),
    0,
  );
  await click("← People");
  await click("Add person");
  await fill("Name", "Unused");
  await click("Save");
  await click(/Unused/);
  await click("Edit person");
  await click("Delete person");
  await page.getByText("Add person").waitFor();
  assert.equal(await page.getByText("Unused").count(), 0);
  console.log("People mobile flow passed");
} finally {
  await browser.close();
}
