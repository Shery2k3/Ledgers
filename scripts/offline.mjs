import { readFile, writeFile, readdir } from "node:fs/promises";
const assets = (
  await readdir(".next/static", { recursive: true, withFileTypes: true })
)
  .filter((f) => f.isFile() && /\.(js|css|woff2)$/.test(f.name))
  .map((f) =>
    ("/" + f.parentPath + "/" + f.name)
      .replaceAll("\\", "/")
      .replace("/.next/static/", "/_next/static/"),
  );
if (!assets.some((x) => x.startsWith("/_next/static/")))
  throw Error("Missing production assets");
const version = (await readFile(".next/BUILD_ID", "utf8")).trim();
const worker = await readFile("scripts/worker.js", "utf8");
await writeFile(
  "public/sw.js",
  "const version=" +
    JSON.stringify(version) +
    ", assets=" +
    JSON.stringify(assets) +
    ";\n" +
    worker,
);
