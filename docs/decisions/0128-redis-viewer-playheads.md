# Redis viewer playheads

## Decision

Extend [ADR 0122](0122-room-viewer-playheads.md) with a Redis-backed store when `REDIS_URL` is configured. The API still checks room membership and playback revision against PostgreSQL before returning reports. Responses exclude members no longer in the room.

One Redis hash per room stores the revision and at most 50 reports. A Lua operation checks revisions, expires old reports using Redis server time, and updates the hash atomically. Reports expire after 15 seconds. A new revision removes reports for the old source. A configured Redis failure returns 503. Requests have bounded connection and command deadlines.

Without `REDIS_URL`, a bounded in-process store remains available for single-process development. It cannot share reports across replicas. The API does not persist playheads in PostgreSQL. The existing per-account request limiter remains process-local.

API typecheck and build passed. Redis runtime behavior, multi-replica sharing, failure recovery and live multi-user reporting remain unverified.
