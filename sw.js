const CACHE_NAME = "readbible-v4.3.0";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon.svg",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./fonts/RIDIBatang.otf",
  "./css/styles.css",
  "./js/storage.js",
  "./js/cloud-sync.js",
  "./js/bible-engine.js",
  "./js/study-tools.js",
  "./js/kids-mode.js",
  "./js/app.js",
  "./BibleApp/bibles.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(APP_SHELL.map((url) => cache.add(url)))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Heavy immutable assets (Bible JSONs, fonts, icons): Cache-First forever (zero data offline)
  if (
    url.pathname.includes("/fonts/") ||
    url.pathname.includes("/icons/") ||
    (url.pathname.includes("/BibleApp/") && url.pathname.endsWith(".json") && !url.pathname.endsWith("my_verses.json"))
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // App shell (HTML / CSS / JS): Network-First when online (instant updates!), Cache fallback when offline (0ms)
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "CACHE_URLS" && Array.isArray(event.data.urls)) {
    event.waitUntil(
      caches.open(CACHE_NAME).then((cache) =>
        Promise.allSettled(event.data.urls.map((u) => cache.add(u)))
      )
    );
  }
});
