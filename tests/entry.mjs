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
  await page.waitForTimeout(340);
  await shot("date-ux");
  await click("Yesterday");
  await click("Yesterday");
  await click("Choose month");
  await click("Next year");
  await click("Previous year");
  await click("Back to calendar");
  await click("Choose year");
  await click("Previous 12 years");
  await click("Next 12 years");
  await page.waitForTimeout(250);
  await shot("years");
  await click("2024");
  await page.waitForTimeout(250);
  await shot("months");
  await click("Feb");
  await click("Previous month");
  await click("Next month");
  await click("29 Feb 2024");
  await page.locator(".whenButtons button").last().click();
  const dial = page.getByRole("slider");
  const open = page.locator(".whenButtons button").last();
  const original = await open.innerText();
  await page.waitForTimeout(300);
  const box = await dial.boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2,
    r = (box.width * 131) / 300;
  await page.touchscreen.tap(x - r, y);
  assert.equal(await dial.getAttribute("aria-label"), "Minute");
  assert.equal(
    await page.getByRole("button", { name: "Pick hours" }).innerText(),
    "09",
  );
  await page.mouse.move(x, y - r);
  await page.mouse.down();
  const angle = (17 * Math.PI) / 30;
  await page.mouse.move(x + r * Math.sin(angle), y - r * Math.cos(angle), {
    steps: 15,
  });
  await page.mouse.up();
  assert.equal(await dial.getAttribute("aria-valuenow"), "17");
  await click("AM");
  await page.waitForTimeout(320);
  await shot("time-ux");
  await click("Cancel");
  assert.equal(await open.innerText(), original);
  await open.click();
  await click("Type time");
  await page.getByLabel("Hour", { exact: true }).fill("13");
  assert.ok(
    await page
      .getByRole("button", { name: "Set time", exact: true })
      .isDisabled(),
  );
  await page.getByLabel("Hour", { exact: true }).fill("12");
  await page.getByLabel("Minute", { exact: true }).fill("07");
  await click("AM");
  await page.waitForTimeout(320);
  await shot("time-manual");
  await click("Dial");
  await click("Pick minutes");
  assert.equal(await dial.getAttribute("aria-valuenow"), "7");
  await click("Set 12:07 AM");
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
    await open.click();
    const sheet = page.locator(".timeSheet");
    assert.ok(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth));
    if (width === 320) {
      await page.waitForTimeout(320);
      await shot("time-small");
    }
    await page.keyboard.press("Escape");
    await sheet.waitFor({ state: "hidden" });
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
    if (width === 320) {
      await page.waitForTimeout(300);
      await shot("date-small");
    }
    await click("Close calendar");
    await click("Close");
  }
  console.log(
    "Date shortcuts, leap day, midnight and responsive controls passed",
  );
} finally {
  await browser.close();
}
