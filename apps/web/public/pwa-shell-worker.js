const CACHE_PREFIX = 'watch-pwa-shell-';
const CACHE_NAME = `${CACHE_PREFIX}v3`;
const OFFLINE_DOCUMENT = '/offline.html';
const OFFLINE_RECOVERY_SCRIPT = '/offline-recovery.js';
const INSTALL_ASSETS = [OFFLINE_DOCUMENT, '/pwa-icon.svg', OFFLINE_RECOVERY_SCRIPT];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(INSTALL_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const requestUrl = new URL(request.url);
  if (requestUrl.origin !== self.location.origin) return;
  if (requestUrl.pathname === OFFLINE_RECOVERY_SCRIPT && !requestUrl.search && request.mode !== 'navigate') {
    event.respondWith(
      caches.open(CACHE_NAME)
        .then(async (cache) => (await cache.match(OFFLINE_RECOVERY_SCRIPT)) || fetch(request))
        .catch(() => fetch(request)),
    );
    return;
  }
  if (request.mode !== 'navigate') return;

  event.respondWith(
    fetch(request).catch(async () => (await caches.match(OFFLINE_DOCUMENT)) || Response.error()),
  );
});
