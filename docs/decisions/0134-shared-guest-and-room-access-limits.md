# Shared guest, password and presence limits

## Decision

Guest creation and upgrade, room password attempts, and presence heartbeats use the existing shared fixed-window limiter. Existing limits remain in place. With `REDIS_URL` configured, requests reserve a bucket before the protected operation and return 503 if the limiter is unavailable. Without Redis, limits remain process-local.

Room password attempts are keyed by the attempt identity and room. A successful password check clears the corresponding bucket and its Redis index entry atomically. Guest invitation attempts retain their separate 250-per-window limit. Short invitation redemption already uses shared client and global limits.

Remaining room and social application limits now use the shared limiter as described in [ADR 0184](0184-shared-room-social-limits.md).

## Verification

API typechecking and compilation cover the integration. Redis expiry, outage behavior, simultaneous password attempts and cross-replica enforcement still require runtime verification.
