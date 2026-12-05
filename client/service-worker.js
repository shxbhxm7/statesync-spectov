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

// Activate only on explicit request from the sole open, non-editor tab.
self.addEventListener("message", (event) => {
  if (event.data?.type !== "ACTIVATE_UPDATE") return;
  const reply = event.ports[0];
  event.waitUntil((async () => {
    try {
      const clients = (await self.clients.matchAll({ type: "window", includeUncontrolled: true }))
        .filter(client => client.url.startsWith(scope));
      const source = clients.find(client => client.id === event.source?.id);
      if (clients.length !== 1 || !source || new URL(source.url).pathname.includes("/editor")) {
        reply?.postMessage({ ok: false, message: "Return home using Back to home and close other StateSync tabs before updating." });
        return;
      }
      await self.skipWaiting();
      reply?.postMessage({ ok: true });
    } catch {
      reply?.postMessage({ ok: false, message: "Update could not be activated. Please try again." });
    }
  })());
});
