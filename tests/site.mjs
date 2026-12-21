import { createServer } from "node:http";
import { readFile, readdir } from "node:fs/promises";
import { extname } from "node:path";
import { chromium } from "playwright";
import assert from "node:assert/strict";
let legacy = true;
const id = (await readFile(".next/BUILD_ID", "utf8")).trim();
const root = "dist/ledgers-" + id;
const files = new Set(
  (await readdir(root, { recursive: true })).map((f) =>
    f.replaceAll("\\", "/"),
  ),
);
const types = {
  ".js": "text/javascript",
  ".html": "text/html",
  ".css": "text/css",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};
const server = createServer(async (req, res) => {
  if (legacy && req.url === "/sw.js") {
    res.writeHead(200, {
      "Content-Type": "text/javascript",
      "Cache-Control": "no-store",
    });
    return res.end(`
      self.addEventListener("install", e=>e.waitUntil(caches.open("ledgers-shell-old")));
      self.addEventListener("activate", e=>e.waitUntil(self.clients.claim()));
    `);
  }
  const name = req.url === "/" ? "index.html" : req.url.slice(1).split("?")[0];
  if (!files.has(name) || !types[extname(name)])
    return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": types[extname(name)] });
  res.end(await readFile(root + "/" + name));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
try {
  process.argv[2] = "http://127.0.0.1:" + server.address().port + "/";
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(12000);
    await page.goto(process.argv[2]);
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    await click("Got it");
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await click("Add transaction");
    await page.getByLabel("Amount (PKR)").fill("25.20");
    legacy = false;
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      window.originalWorker = navigator.serviceWorker.controller;
      await reg.update();
    });
    await page.waitForFunction(
      () => navigator.serviceWorker.controller !== window.originalWorker,
    );
    assert.equal(await page.getByLabel("Amount (PKR)").inputValue(), "25.20");
    await click("Save transaction");
    await page.locator("dialog").waitFor({ state: "hidden" });
    await page.evaluate(() => localStorage.removeItem("ledgers-last-release"));
    await page.context().setOffline(true);
    await page.reload();
    await click("Got it");
    await page.getByText("−Rs 25", { exact: true }).first().waitFor();
    console.log(
      "Legacy upgrade activated without closing an editor, then reopened offline",
    );
  } finally {
    await browser.close();
  }
  await import("./device.mjs");
} finally {
  server.close();
}
