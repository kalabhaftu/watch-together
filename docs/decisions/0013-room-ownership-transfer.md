# ADR 0013: Transfer room ownership

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

The product brief requires host transfer. An owner currently cannot leave a room, and the room schema already stores one owner plus owner/member membership roles. Ownership changes should preserve the room and all of its contents.

## Decision

- Add owner-only `PATCH /rooms/:id/owner` with exactly `{userId}`. The target must be another current room member.
- Lock the room row first, verify both the room owner ID and the actor's owner membership, and perform the role and `rooms.ownerId` changes in one transaction. Demote the current owner before promoting the target to satisfy the one-owner unique index.
- Serialize against room creation by locking the target account before checking the existing 20-owned-room limit. Reject a transfer that would exceed that limit.
- Keep the previous owner as a member. Preserve other memberships, room lock state, invitations, messages, playback, and watchlists. The former owner can leave through the existing member flow.
- The web interface requires an explicit confirmation and applies the returned ownership state only after the API succeeds. Clients that are already viewing the room must reload room details to receive the new role.

## Consequences

Ownership can move without deleting or recreating a room, and its membership limit remains enforced. No migration is required. API/database concurrency, browser interaction, and desktop behavior remain unverified; the desktop ownership interface is not part of this web-first slice.
