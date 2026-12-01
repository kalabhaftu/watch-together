# ADR 0020: Web PWA offline shell

## Decision

The web app exposes a standalone install manifest and registers its service worker only in production. The worker handles same-origin GET page navigations with network-first behavior and falls back to a generic static offline document when the network request fails.

The worker caches only that generic offline document and its static icon. It never stores authenticated HTML, API responses, messages, account data, or media. The offline screen tells users those private pages and media are unavailable offline.

## Consequences

- Basic install metadata and an offline navigation fallback require no backend or package dependency.
- HTTPS (or localhost) is required for service-worker registration by browsers.
- Browser-specific installation and offline behavior still need runtime verification.
- Adding offline access to private content would require a separate security and product decision.
