# Redis realtime events

## Decision

When `REDIS_URL` is configured, API instances relay transient room invalidations and direct-message wake-ups through Redis Pub/Sub. The originating instance delivers locally and ignores its own relayed messages. No message bodies or media URLs are published to Redis.

Room recipients re-read playback, queue and membership from PostgreSQL. Typing visibility and block exclusions are recalculated. Membership revocations close streams on other instances. If the relay fails, room streams close without signaling a membership revocation. Authorized clients receive a retryable SSE response while the relay is unavailable. Active rooms also reconcile in staggered batches to recover missed notifications.

Direct-message recipients recheck conversation access before receiving remote wake-ups. Typing identity and visibility are checked again. Direct-message polling remains the recovery path for missed notifications. Without `REDIS_URL`, both hubs remain process-local.

Pub/Sub is transient and does not provide durable delivery. Database reads and client polling remain authoritative. Rate limiting is still process-local. API typecheck and build passed. Cross-instance delivery, revocation, outage and recovery behavior remain runtime-unverified.
