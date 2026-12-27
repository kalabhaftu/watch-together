# Public build asset caching

The production service worker caches immutable public Next.js build assets after they are requested. It fetches them without credentials and accepts only same-origin successful, non-redirected responses with public immutable cache directives and a declared size of at most 2 MiB. The cache retains at most 64 entries and evicts the oldest entries first.

Navigation remains network-first with the generic offline document as fallback. Pages, API responses, private media, account data and messages are excluded. Build URLs with query strings are left to the browser's normal network cache.

JavaScript syntax checks passed. Browser installation, offline navigation, cache eviction and upgrade behavior remain unverified.
