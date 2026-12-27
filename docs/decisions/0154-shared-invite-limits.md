# Shared invitation and suggestion creation limits

## Decision

Room invite creation and queue suggestion creation use the existing Redis-backed limiter when configured. Limits are consumed before opening the database transaction to avoid holding row locks during a Redis request. The existing ownership and membership checks still run in the transaction. Deletion and revocation retain their local limits.

## Verification

API TypeScript and compilation passed. Cross-replica enforcement and Redis outage behavior remain unverified.
