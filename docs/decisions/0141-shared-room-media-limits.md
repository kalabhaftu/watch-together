# Shared room media limits

## Decision

Room call token issuance, local-playback stream tokens and call-state reads use the shared rate limiter when Redis is configured. Existing limits and scopes remain unchanged.

Token issuance checks membership before consuming the limits and rechecks authorization under the existing database transaction. Redis requests run before the transaction so a slow store does not hold room locks. Stream stop and revocation remain available independently of the limiter.

## Verification

API typechecking and compilation passed. LiveKit behavior and Redis enforcement across replicas remain unverified.
