# ADR 0012: Owner-controlled room access locking

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

The product brief calls for owners to lock rooms. Reusable bearer invitations and recipient-targeted invitations are separate join paths, so both must observe the same access state. Locking should pause new arrivals without interrupting members already watching together.

## Decision

- Store a non-null `rooms.locked` boolean defaulting to false. Expose the lock state in room details and allow only the current owner to change it through `PATCH /rooms/:id/lock` with exactly `{locked:boolean}`.
- Lock the room row while changing its state. Reusable-link join and targeted-invitation acceptance use the same room-first lock ordering and reject new memberships while locked. Repeated redemption by an existing member remains idempotent.
- While locked, reject creation of both reusable and targeted invitations. Keep existing active reusable links and pending targeted invitations intact; attempts to join are blocked until an owner unlocks the room, after which unexpired invitations may be used.
- Preserve access for current members, including room details, chat, watchlists, playback and event streams. Locking does not remove members or change their permissions.
- Keep the web and Tauri interfaces on the shared API contract. Show the state to members; show controls only to owners and disable new invitation creation while locked. Include `roomLocked` in pending targeted-invitation rows so invitees see why Accept is paused; keep Decline available.

## Consequences

The room owner can pause arrivals without changing membership or invalidating invitations. The lock field requires migration 0020, which is applied to the isolated verification database. PostgreSQL locking, owner authorization, invitation creation/join enforcement, browser behavior, and desktop UI/native build/runtime remain unverified.
