# Shared chat rate limits

## Decision

Room and direct-message posting, editing, deletion, reactions and typing use the existing shared rate limiter when Redis is configured. The limits and scope names stay unchanged. The in-process limiter remains the fallback when Redis is not configured.

Configured Redis failures return 503 before the operation proceeds. The limiter uses hashed identities, bounded bucket tracking and a fixed window. Chat limits are consumed before database transactions so Redis delays do not extend message locks.

## Verification

API typechecking and compilation passed. Redis outage, expiry and concurrent enforcement across replicas remain unverified. Additional room and social limits are covered by [ADR 0184](0184-shared-room-social-limits.md).
