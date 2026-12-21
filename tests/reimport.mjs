import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import { readCSV, parse } from "../app/ledger.ts";
const file = process.argv[2];
const rows = readCSV(fs.readFileSync(file, "utf8"));
const expected = rows.reduce(
  (total, { fields: f }) =>
    total + parse(f[2]) * (f[1] === "(+) Income" ? 1 : -1),
  0,
);
const formatted = "Rs " + Math.round(expected / 100).toLocaleString("en-US");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  page.setDefaultTimeout(12000);
  page.on("dialog", (d) => (d.type() === "confirm" ? d.accept() : d.dismiss()));
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto("http://127.0.0.1:3001");
  await page.getByRole("button", { name: "Got it", exact: true }).click();
  async function preview() {
    await page.getByRole("button", { name: /Import MyMoney/ }).click();
    await page.locator("input[type=file]").setInputFiles(file);
    await page
      .getByText(rows.length + " ready · 0 flagged · 0 skipped")
      .waitFor();
    assert.equal(
      await page.getByLabel("Balance method").inputValue(),
      "combined",
    );
  }
  await preview();
  await click("Import " + rows.length + " rows");
  await page.getByText("Migration complete").waitFor();
  await page.reload();
  assert.equal(await page.locator("h2").innerText(), formatted);
  await click("Analytics");
  await click("All time");
  await page.getByText("Cash flow · " + formatted).click();
  assert.doesNotMatch(
    await page.locator(".breakdown").innerText(),
    /Balance Adjustment|Opening Balance|Transportation/,
  );
  await click("Income");
  await page.getByText("Total income").waitFor();
  assert.doesNotMatch(
    await page.locator(".breakdown").innerText(),
    /Project Income|Opening Balance|Balance Adjustment/,
  );
  await click("Settings");
  await click("Backup & restore");
  await click("Save local copy");
  await page.getByText(/Latest · Manual/).waitFor();
  await click("Close");
  await click("Settings");
  await click("Reset data");
  assert.equal(await page.getByText("Erase all data").isDisabled(), true);
  await page.getByLabel("Type RESET").fill("RESET");
  await click("Erase all data");
  await page.getByText("No transactions yet").waitFor();
  await page.reload();
  await click("Settings");
  await click("Backup & restore");
  await page.getByText("Save local copy").waitFor();
  assert.equal(await page.getByText(/Latest ·/).count(), 0);
  await click("Close");
  await preview();
  console.log(
    "Combined CSV, charts, local snapshot removal and reimport passed",
  );
} finally {
  await browser.close();
}
