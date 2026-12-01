# ADR 0014: Manage reusable room invitations

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

Reusable invitation tokens are bearer secrets. Owners need to revoke links that may have been shared too widely, but the service stores only token hashes and must not expose those hashes through management APIs.

## Decision

- Allow only the current room owner to list active reusable invitations and revoke an active invitation.
- Return only invitation ID, creation/expiry timestamps, use count, and use limit. Never return token hashes or attempt to reconstruct the raw token after its one-time creation response.
- Revoke by setting the existing `revokedAt` field under the room's update lock. This remains available while a room is locked; locking pauses creation and joins but does not disable access management.
- Keep current-member idempotent redemption behavior: a revoked token cannot add a new member, while an already-current member's repeat redemption does not create another membership.
- Remove expired, exhausted, and revoked invitation rows during normal invite creation pruning; no schema migration or token-history table is needed.

## Consequences

Owners can stop future joins through a shared link without invalidating current memberships. The web interface displays active-link metadata and requires confirmation before revocation. PostgreSQL ordering, browser behavior, and desktop management remain unverified; desktop create/copy behavior continues to use the shared API.
