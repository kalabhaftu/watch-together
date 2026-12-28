# 0277 Conditional notification pages

## Decision

Authenticate every notification-list request before comparing validators. Derive the ETag from the account scope, query and serialized response. Return 304 only for an exact match. Keep mutation endpoints uncached.

The Web proxy forwards validated ETags and 304 responses. The browser keeps at most eight validated pages in memory, keyed by their exact request URL. Clear the cache on notification mutations and session changes, including a cross-tab change signal. Notification content is never persisted by this cache.

## Consequences

Conditional requests reduce repeated response transfer. The API still reads and serializes the page to determine whether it changed. An account change produces a different validator. Browser and API runtime behavior remain unverified.
