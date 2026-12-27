# Shared authentication rate limits

## Decision

Login, registration, verification, password reset, email changes and account settings reserve fixed-window limits before performing their protected operations. With `REDIS_URL`, Redis atomically checks the bucket and a bounded index. Identifiers are hashed before use in Redis keys.

Configured Redis failures return 503 before the protected operation. Connection and command waits are bounded. Without Redis, these operations use the existing process-local limiter.

Shared-browser start and status requests also use the shared limiter. Account deletion and guest clearing also use it. Discovery also uses shared per-user and global request limits. Other limits, including guest creation and upgrade, room actions, invitations and presence, remain process-local. They need separate migration before multiple API instances can enforce those limits globally.

API typecheck and build passed. Redis failure, expiry and multi-instance behavior remain runtime-unverified.
