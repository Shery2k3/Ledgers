import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => d.accept());
  p.setDefaultTimeout(9000);
  const button = (name) => p.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const snapshot = () =>
    p.evaluate(async () => {
      const db = await new Promise((resolve, reject) => {
        const r = indexedDB.open("Ledgers");
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
      try {
        return await new Promise((resolve, reject) => {
          const r = db.transaction("books").objectStore("books").getAll();
          r.onsuccess = () => resolve(r.result);
          r.onerror = () => reject(r.error);
        });
      } finally {
        db.close();
      }
    });
  const shot = (name) => p.screenshot({ path: ".next/" + name + ".png" });
  const account = p.getByRole("combobox", { name: "Account", exact: true });
  await p.goto("http://127.0.0.1:" + (process.argv[2] || "3001"));
  await p.getByRole("button", { name: "Got it", exact: true }).click();
  await click("Add transaction");
  assert.equal(await account.inputValue(), "Card");
  await click("Close");
  await p.getByRole("button", { name: /Import MyMoney/ }).click();
  const csv = [
    "TIME,TYPE,AMOUNT,CATEGORY,ACCOUNT,NOTES",
    ...["Oct", "Nov", "Dec"].map(
      (m) =>
        '"' +
        m +
        ' 01, 2026 12:00 PM",(-) Expense,2500,Bills,Card,Home internet',
    ),
    '"Dec 02, 2026 1:00 PM",(+) Income,50000,Salary,Card,December salary',
    '"Dec 01, 2025 1:00 PM",(+) Income,40000,Salary,Card,November salary',
  ];
  await p.locator("input[type=file]").setInputFiles({
    name: "sample.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv.join("\n")),
  });
  await p.getByLabel("Balance method").selectOption("combined");
  await click("Import 5 rows");
  await click("Dismiss");
  const before = await snapshot();
  await click("Accounts");
  await p.getByLabel("Default account").selectOption("Cash");
  await click("Organize");
  await click("Move Fuel up");
  await click("Delete Bills");
  await shot("organize");
  await click("Done");
  await click("Analytics");
  await click("Budgets");
  await click("Add budget");
  await p.getByLabel("Monthly limit").fill("12000");
  await click("Save budget");
  await p.reload();
  await click("Add transaction");
  assert.equal(await account.inputValue(), "Cash");
  const checkPicker = async () => {
    await p.locator(".picker label button").click();
    const list = await p.locator(".options button").allTextContents();
    assert.equal(list[0], "Fuel");
    assert.ok(!list.includes("Bills"));
    await click("Close");
  };
  await checkPicker();
  await p
    .getByRole("button", { name: /Home internet/ })
    .first()
    .click();
  await click("Edit");
  assert.equal(await account.inputValue(), "Card");
  assert.match(await p.locator(".picker label button").innerText(), /Bills/);
  await checkPicker();
  await click("Accounts");
  await click("Organize");
  await click("Restore Bills");
  await click("Done");
  await click("Analytics");
  await click("Budgets");
  await button("Edit budget for Fuel").waitFor();
  await click("Add budget");
  await p
    .getByRole("combobox", { name: "Category", exact: true })
    .selectOption("Bills");
  await p.getByLabel("Monthly limit").fill("2000");
  await click("Save budget");
  await shot("budgets");
  await click("Recurring");
  await shot("recurring");
  await p.locator(".repeats summary").first().click();
  assert.equal(await p.locator(".repeats .transactions button").count(), 3);
  await p.locator(".repeats .transactions button").first().click();
  await click("Close");
  await click("Savings");
  await shot("savings");
  await click("Previous year");
  await click("Next year");
  for (const width of [320, 390, 844, 1280]) {
    await p.setViewportSize({ width, height: 870 });
    for (const name of ["Budgets", "Recurring", "Savings", "Trends"]) {
      await click(name);
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        name + width,
      );
      if (width === 1280) await shot(name + "Wide");
    }
  }
  assert.deepEqual(await snapshot(), before);
  assert.deepEqual(errors, []);
  console.log(
    "Preferences, analytics, historical edits and unchanged ledger storage passed",
  );
} finally {
  await browser.close();
}
