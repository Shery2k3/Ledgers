import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  page.setDefaultTimeout(15000);
  const button = (name) =>
    page.getByRole("button", { name, exact: typeof name === "string" });
  const click = (name) => button(name).click();
  const dialog = page.locator("dialog");
  async function check(cash, net, owed, owe) {
    await dialog.waitFor({ state: "hidden" });
    const rupees = (n) => (n < 0 ? "−" : "") + "Rs " + Math.abs(n);
    await page
      .getByRole("heading", { name: rupees(cash), exact: true })
      .waitFor();
    await page
      .getByText("Net position · " + rupees(net), { exact: true })
      .waitFor();
    await button("Owed to you " + rupees(owed)).waitFor();
    await button("You owe " + rupees(owe)).waitFor();
    console.log({ cash, net, owed, owe });
  }
  await page.goto(process.env.LEDGERS_TEST_URL || "http://localhost:3000");
  await click("Got it");
  await check(0, 0, 0, 0);
  for (const [kind, amount] of [
    [/^Friend paid/, 100],
    [/^Lent/, 200],
  ]) {
    await click("Add transaction");
    await click("More");
    await click(kind);
    await dialog.getByLabel("Amount (PKR)").fill(String(amount));
    if (amount === 100) {
      await page.getByPlaceholder("New person").fill("Tester");
      await click("Add");
    }
    await click("Save transaction");
    if (amount === 100) await check(0, -100, 0, 100);
    else await check(-200, -100, 200, 100);
  }
  await click("People");
  await click(/Tester/);
  await click("Settle all");
  await dialog.getByText(/^You receive Rs 100$/).waitFor();
  await dialog.getByText(/Card balance −Rs 200 → −Rs 100/).waitFor();
  await click("Confirm settlement");
  await page.getByText("All settled").waitFor();
  await click("Overview");
  await check(-100, -100, 0, 0);
  await page.reload();
  await check(-100, -100, 0, 0);
  assert.match(
    await button(/Offset with Tester/).innerText(),
    /Rs 100\s+No cash moved/,
  );
} finally {
  await browser.close();
}
