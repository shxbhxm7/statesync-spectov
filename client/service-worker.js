/* global VERSION, ASSETS, caches, self */

const PREFIX = "statesync-shell-";
const CACHE = PREFIX + VERSION;
const scope = self.registration.scope;

const shell = new URL("index.html", scope).href;

const assets = new Set(ASSETS.map((path) => new URL(path, scope).href));

async function getCachedResource(url, request) {
  const cache = await caches.open(CACHE);

  const cached = await cache.match(url, {
    ignoreVary: true,
  });

  return cached || fetch(request);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll([...assets])),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(PREFIX) && key !== CACHE) {
          await caches.delete(key);
        }
      }

      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/") ||
    url.pathname === "/ws"
  ) {
    return;
  }

  if (request.mode === "navigate" && request.url.startsWith(scope)) {
    event.respondWith(getCachedResource(shell, request));

    return;
  }

  const assetUrl = url.origin + url.pathname;

  if (assets.has(assetUrl)) {
    event.respondWith(getCachedResource(assetUrl, request));
  }
});
