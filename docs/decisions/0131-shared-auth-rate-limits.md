# Shared authentication rate limits

## Decision

Login, registration, verification, password reset, email changes and account settings reserve fixed-window limits before performing their protected operations. With `REDIS_URL`, Redis atomically checks the bucket and a bounded index. Identifiers are hashed before use in Redis keys.

Configured Redis failures return 503 before the protected operation. Connection and command waits are bounded. Without Redis, these operations use the existing process-local limiter.

Shared-browser start, status, join-credential and controller assignment requests also use the shared limiter. See [ADR 0136](0136-shared-browser-credential-limits.md). Account deletion, guest clearing and discovery use it. Guest creation and upgrade, room password attempts, short invitation redemption and presence heartbeats now use the shared limiter as well. See [ADR 0134](0134-shared-guest-and-room-access-limits.md). Other room and social write limits remain process-local.

API typecheck and build passed. Redis failure, expiry and multi-instance behavior remain runtime-unverified.
