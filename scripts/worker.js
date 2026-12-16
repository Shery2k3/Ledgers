/* version and assets are injected by the production build. */
const prefix = "ledgers-shell-";
const current = prefix + version;
const paths = [
  "/",
  "/manifest.webmanifest",
  "/mark.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png",
  ...assets,
];
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(current)
      .then((cache) =>
        cache.addAll(
          paths.map((path) => new Request(path, { cache: "reload" })),
        ),
      ),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== current) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request,
    url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    !paths.includes(url.pathname)
  )
    return;
  if (url.pathname === "/" && request.mode !== "navigate") return;
  event.respondWith(
    (async () => {
      const cached = await (await caches.open(current)).match(url.pathname);
      return cached || fetch(request);
    })(),
  );
});
