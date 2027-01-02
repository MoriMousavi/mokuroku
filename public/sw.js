/* Cache only explicitly public, static assets. Never cache pages, API responses,
 * RSC payloads, or private book covers and photos. */
const CACHE_PREFIX = "mokuroku-public-static-";
const CACHE_NAME = CACHE_PREFIX + "v2";
const MAX_ENTRIES = 200;

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const names = await caches.keys();
        await Promise.all(
          names
            .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
            .map((name) => caches.delete(name)),
        );
      } catch {
        // Continue activating even if Cache Storage is unavailable.
      }
      await self.clients.claim();
    })(),
  );
});

function isPublicStatic(url) {
  if (url.origin !== self.location.origin || url.search) return false;
  const path = url.pathname;
  if (
    path.startsWith("/_next/static/") &&
    /\.(?:js|css|woff2?|ttf|otf|png|jpe?g|webp|avif|gif|svg|ico)$/.test(path)
  ) {
    return true;
  }
  if (
    /^\/(?:brand|icons|badges|flags)\/[^/]+\.(?:svg|png|webp|ico)$/.test(path)
  ) {
    return true;
  }
  if (/^\/fonts\/[^/]+\.woff2$/.test(path)) return true;
  return path === "/favicon.ico" || path === "/apple-icon.png";
}

let generation = 0;

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_ENTRIES; i++) {
    await cache.delete(keys[i]);
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.mode === "navigate") return;
  if (request.headers.has("RSC") || request.headers.has("range")) return;

  const url = new URL(request.url);
  if (!isPublicStatic(url)) return;

  const started = generation;
  event.respondWith(
    (async () => {
      let cache = null;
      let cached;
      try {
        cache = await caches.open(CACHE_NAME);
        cached = await cache.match(request);
      } catch {
        // Cache Storage is optional; load the asset from the network if it fails.
        cache = null;
        cached = undefined;
      }
      const immutable = url.pathname.startsWith("/_next/static/");

      if (cached && immutable) return cached;
      if (cached) {
        const storedAt = Number(cached.headers.get("x-mokuroku-cached-at") || 0);
        if (Date.now() - storedAt < 7 * 24 * 60 * 60 * 1000) return cached;
      }

      try {
        // Public files do not need cookies.
        const response = await fetch(request.url, {
          credentials: "omit",
          mode: "same-origin",
        });
        const control = response.headers.get("Cache-Control") || "";
        const type = response.headers.get("Content-Type") || "";
        if (
          cache &&
          response.ok &&
          response.status === 200 &&
          response.type === "basic" &&
          !response.redirected &&
          !/private|no-store/i.test(control) &&
          !response.headers.has("Set-Cookie") &&
          !/text\/html|application\/json/i.test(type) &&
          started === generation
        ) {
          const headers = new Headers(response.headers);
          headers.set("x-mokuroku-cached-at", String(Date.now()));
          const copy = new Response(response.clone().body, {
            status: response.status,
            statusText: response.statusText,
            headers,
          });
          try {
            await cache.put(request, copy);
            if (started !== generation) {
              await caches.delete(CACHE_NAME);
            } else {
              await trim(cache);
            }
          } catch {
            // Storage may be unavailable or full; still return the network response.
          }
        }
        return response;
      } catch (error) {
        if (cached) return cached;
        throw error;
      }
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "MOKUROKU_CLEAR_CACHE") {
    generation++;
    event.waitUntil(
      (async () => {
        try {
          const names = await caches.keys();
          await Promise.all(
            names
              .filter((name) => name.startsWith("mokuroku-"))
              .map((name) => caches.delete(name)),
          );
        } finally {
          if (event.ports && event.ports[0]) event.ports[0].postMessage({ ok: true });
        }
      })(),
    );
  }
});
