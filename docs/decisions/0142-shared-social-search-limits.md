# Shared social and message search limits

## Decision

Friend requests, username searches, and room and direct-message searches use the shared rate limiter when Redis is configured. Existing scope names, limits and windows are unchanged. Without Redis configuration the limiter uses its existing process-local implementation.

Blocking and unblocking remain available without a Redis dependency so an outage cannot prevent a user from protecting their account. Existing authorization checks remain in place.

## Verification

API typechecking and compilation passed. Redis outage and cross-replica enforcement have not been verified in a running deployment.
