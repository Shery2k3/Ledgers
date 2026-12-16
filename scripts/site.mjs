import { readFile, copyFile, mkdir, readdir } from "node:fs/promises";
import { dirname } from "node:path";
const id = (await readFile(".next/BUILD_ID", "utf8")).trim();
if (!/^[\w-]+$/.test(id)) throw Error("Invalid build ID");
const root = "dist/ledgers-" + id;
async function copy(file, path) {
  await mkdir(dirname(root + "/" + path), { recursive: true });
  await copyFile(file, root + "/" + path);
}
await copy(".next/server/app/index.html", "index.html");
await copy(
  ".next/server/app/manifest.webmanifest.body",
  "manifest.webmanifest",
);
for (const file of [
  "icon-192.png",
  "icon-512.png",
  "mark.svg",
  "apple-touch-icon.png",
  "sw.js",
])
  await copy("public/" + file, file);
for (const file of await readdir(".next/static", { recursive: true })) {
  if (/\.(js|woff2|css)$/.test(file))
    await copy(".next/static/" + file, "_next/static/" + file);
}
console.log(root);
