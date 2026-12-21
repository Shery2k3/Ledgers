import releases from "../app/releases.json" with { type: "json" };
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  page.setDefaultTimeout(12000);
  await page.clock.setFixedTime(new Date(2026, 11, 21, 16));
  page.on("pageerror", console.error);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto(process.env.LEDGERS_TEST_URL || "http://127.0.0.1:3001");
  await page.locator(".releaseNotes").waitFor();
  assert.equal(await page.locator(".releaseHistory").count(), 0);
  await click("Got it");
  await click("Settings");
  await page.getByRole("button", { name: /What.s new/ }).click();
  assert.deepEqual(
    await page.locator(".releaseHistory summary strong").allTextContents(),
    releases.map((r) => "v" + r.version),
  );
  assert.equal(await page.locator(".releaseHistory details[open]").count(), 1);
  await page
    .locator("dialog")
    .screenshot({ path: ".next/history.png", animations: "disabled" });
  await page.locator(".releaseHistory summary").last().click();
  await page.locator(".releaseHistory article").last().waitFor();
  await click("Got it");
  await click("Settings");
  await page.getByLabel("Show paisa").check();
  page.on("dialog", (dialog) => dialog.accept());
  await click("Import MyMoney CSV");
  const rows = Array.from({ length: 40 }, (_, i) => {
    const price = i === 0 ? 11511 : i === 39 ? 551.72 : 900;
    const category = ["Food", "Transport", "Shopping", "Bills"][i % 4];
    return [
      "Dec " + String((i % 17) + 1).padStart(2, "0") + ", 2026 2:55 AM",
      "(-) Expense",
      price,
      category,
      "Cash",
      i ? "Expense " + i : "KE electricity bill",
    ]
      .map((x) => '"' + x + '"')
      .join(",");
  });
  await page.locator("input[type=file]").setInputFiles({
    name: "money.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      ["TIME,TYPE,AMOUNT,CATEGORY,ACCOUNT,NOTES", ...rows].join("\n"),
    ),
  });
  await click("Import 40 rows");
  await page.getByText("Migration complete").waitFor();
  await click("Analytics");
  const check = async (selector, name) => {
    const box = page.locator(selector);
    const amounts = await box.locator("strong").allTextContents();
    assert.ok(amounts.length);
    for (const value of amounts)
      assert.match(value, /^\u2212?Rs [\d,]+\.\d{2}$/);
    assert.ok(await box.evaluate((el) => el.scrollWidth <= el.clientWidth));
    if (name)
      await box.screenshot({
        path: ".next/" + name + ".png",
        animations: "disabled",
      });
    return amounts;
  };
  async function assertInsets() {
    const insets = await page
      .locator(".facts > *")
      .evaluateAll((cards) =>
        cards.flatMap((card) =>
          Array.from(
            card.children,
            (child) =>
              child.getBoundingClientRect().left -
              card.getBoundingClientRect().left,
          ),
        ),
      );
    assert.equal(insets.length, 12);
    assert.ok(
      Math.max(...insets) - Math.min(...insets) < 1,
      JSON.stringify(insets),
    );
  }
  for (const width of [320, 360, 390, 430, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    const amounts = await check(
      ".highlights",
      width === 390 ? "highlights" : null,
    );
    assert.equal(amounts[0], "Rs 2,202.99");
    assert.equal(amounts[3], "Rs 1,156.57");
    assert.ok(
      await page.locator(".facts strong").evaluateAll((els) =>
        els.every((el) => {
          const r = document.createRange();
          r.selectNodeContents(el);
          return r.getClientRects().length === 1;
        }),
      ),
    );
    await assertInsets();
    const right = await page
      .locator(".breakdown strong")
      .evaluateAll((nodes) =>
        nodes.map((n) => n.getBoundingClientRect().right),
      );
    assert.ok(right.length >= 3 && Math.max(...right) - Math.min(...right) < 1);
    if (width === 390)
      await page
        .locator(".breakdown")
        .screenshot({ path: ".next/categories.png" });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await click("Budgets");
  const budget = await check(".forecast", "forecast");
  assert.equal(budget[2], "Rs 2,202.99");
  await click("Trends");
  await click("Settings");
  await page.getByLabel("Show paisa").uncheck();
  await click("Close");
  await page.getByText("Rs 2,203", { exact: true }).first().waitFor();
  await assertInsets();
  await page
    .locator(".facts")
    .screenshot({ path: ".next/whole.png", animations: "disabled" });
  console.log("Highlights, category alignment and Budgets passed");
} finally {
  await browser.close();
}
