/* version and assets are injected by the production build. */
const prefix = "ledgers-shell-";
const interactive = prefix + "interactive-";
const current = interactive + version;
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
    (async () => {
      const previous = await caches.keys();
      const cache = await caches.open(current);
      await cache.addAll(
        paths.map((path) => new Request(path, { cache: "reload" })),
      );
      // Legacy pages have no update button. Activate only after the entire
      // shell is ready, without navigating any open ledger or editor.
      if (
        self.registration.active &&
        !previous.some((key) => key.startsWith(interactive) && key !== current)
      )
        await self.skipWaiting();
    })(),
  );
});
self.addEventListener("message", (event) => {
  if (event.data === "ACTIVATE_UPDATE") event.waitUntil(self.skipWaiting());
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // A second window may still need its previous lazy-loaded chunks.
      const older = (await caches.keys()).filter(
        (key) => key.startsWith(prefix) && key !== current,
      );
      for (const key of older.slice(0, -1)) await caches.delete(key);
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
    (!paths.includes(url.pathname) &&
      !url.pathname.startsWith("/_next/static/"))
  )
    return;
  if (url.pathname === "/" && request.mode !== "navigate") return;
  event.respondWith(
    (async () => {
      const cached = await (await caches.open(current)).match(url.pathname);
      if (cached) return cached;
      if (url.pathname.startsWith("/_next/static/")) {
        for (const key of await caches.keys()) {
          if (!key.startsWith(prefix) || key === current) continue;
          const old = await (await caches.open(key)).match(url.pathname);
          if (old) return old;
        }
      }
      return fetch(request);
    })(),
  );
});
