import { createServer } from "node:http";
import { readFile, readdir } from "node:fs/promises";
import { extname } from "node:path";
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
  const name = req.url === "/" ? "index.html" : req.url.slice(1).split("?")[0];
  if (!files.has(name) || !types[extname(name)])
    return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": types[extname(name)] });
  res.end(await readFile(root + "/" + name));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
try {
  process.argv[2] = "http://127.0.0.1:" + server.address().port + "/";
  await import("./device.mjs");
} finally {
  server.close();
}
