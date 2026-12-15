const CACHE = "fitlife-clock-v6";
const ROOT = new URL("./", self.location);
const SHELL = [
  "",
  "index.html",
  "privacy/",
  "terms/",
  "css/styles.css",
  "js/app.js",
  "js/logic.js",
  "js/store.js",
  "js/pin.js",
  "js/geocode.js",
  "config.js",
  "assets/logo.png",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png",
  "icons/favicon.png",
].map((path) => new URL(path, ROOT).href);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === "navigate") return caches.match(new URL("./index.html", self.location));
        return new Response("Offline", { status: 503, headers: { "content-type": "text/plain" } });
      }),
  );
});
