// Cache only immutable, public Next.js build assets requested by the browser.
// Pages, API responses, private media and authenticated requests never enter this cache.
const STATIC_CACHE_PREFIX = 'watch-pwa-static-';
const STATIC_CACHE_NAME = `${STATIC_CACHE_PREFIX}v1`;
const MAX_STATIC_ENTRIES = 64;
const MAX_STATIC_BYTES = 2 * 1024 * 1024;
let staticWrites = Promise.resolve();

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith(STATIC_CACHE_PREFIX) && key !== STATIC_CACHE_NAME)
      .map((key) => caches.delete(key)),
  )));
});

function isPublicBuildAsset(request) {
  const url = new URL(request.url);
  return request.method === 'GET' && request.mode !== 'navigate' && url.origin === self.location.origin &&
    url.pathname.startsWith('/_next/static/') && !url.search &&
    /\.(?:js|css|woff2?|ttf|png|svg|webp|avif)$/i.test(url.pathname) &&
    !request.headers.has('authorization') && !request.headers.has('range');
}

function canStoreBuildAsset(response) {
  const control = response.headers.get('cache-control') ?? '';
  const length = Number(response.headers.get('content-length'));
  const type = response.headers.get('content-type') ?? '';
  return response.ok && response.type === 'basic' && !response.redirected &&
    /\bpublic\b/i.test(control) && /\bimmutable\b/i.test(control) &&
    !/\b(?:private|no-store|no-cache)\b/i.test(control) &&
    !/text\/html/i.test(type) && Number.isSafeInteger(length) && length > 0 && length <= MAX_STATIC_BYTES;
}

function storeBuildAsset(cache, request, response) {
  // Serialize eviction across simultaneous chunk requests.
  staticWrites = staticWrites.catch(() => undefined).then(async () => {
    await cache.put(request, response);
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_STATIC_ENTRIES)).map((key) => cache.delete(key)));
  });
  return staticWrites.catch(() => undefined);
}

self.addEventListener('fetch', (event) => {
  if (!isPublicBuildAsset(event.request)) return;
  const result = (async () => {
    const request = new Request(event.request, { credentials: 'omit' });
    let cache;
    try {
      cache = await caches.open(STATIC_CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return { response: cached, stored: Promise.resolve() };
    } catch {
      // Cache storage is optional, including in private browsing.
    }
    const response = await fetch(request);
    const stored = cache && canStoreBuildAsset(response)
      ? storeBuildAsset(cache, request, response.clone()) : Promise.resolve();
    return { response, stored };
  })();
  event.respondWith(result.then(({ response }) => response));
  event.waitUntil(result.then(({ stored }) => stored).catch(() => undefined));
});
