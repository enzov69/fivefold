const VERSION = "fivefold-1650899c98d7";
const ASSETS = ["./","./assets/index-KrLyo3eB.css","./assets/index-csFp8XOn.js","./index.html","./icons/apple-touch-icon.png","./icons/favicon-32.png","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png","./manifest.webmanifest"];
// Fivefold service worker: makes the app work offline. It never contacts any server other
// than the one the app was loaded from, and never touches your data.
// The build prepends VERSION (a hash of the app's files) and ASSETS (every file to cache).

const sw = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));

/** Cache lookups ignore query strings and Vary headers so offline loads always hit. */
const MATCH = { ignoreSearch: true, ignoreVary: true };
/** This app's caches are named "fivefold-<hash>"; caches of anything else on this site are left alone. */
const CACHE_PREFIX = VERSION.slice(0, VERSION.lastIndexOf('-') + 1);

sw.addEventListener('install', (event) => {
  // `cache: 'reload'` skips the HTTP cache so a new version never caches stale files.
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })))));
});

sw.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => sw.clients.claim()),
  );
});

// The page asks for this only when the person taps "Update ready".
sw.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') void sw.skipWaiting();
});

sw.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== sw.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(
      caches
        .match('./', MATCH)
        .then((hit) => hit ?? caches.match('./index.html', MATCH))
        .then((hit) => hit ?? fetch(request)),
    );
    return;
  }
  event.respondWith(caches.match(request, MATCH).then((hit) => hit ?? fetch(request)));
});
