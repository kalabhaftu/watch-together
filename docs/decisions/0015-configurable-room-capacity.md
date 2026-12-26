# ADR 0015: Configurable room capacity

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

The product brief calls for configurable participant limits, while room joins previously used a fixed limit of 50. Owners need to set smaller limits for private rooms and may raise them only to a bounded maximum.

## Decision

- Persist `rooms.max_members` with a default of 50 and a database constraint from 2 through 50. Existing rooms keep the previous limit after migration.
- Include `maxMembers` in room summaries shared by the API and clients.
- Allow only the current room owner to update capacity through `PATCH /rooms/:id/capacity` with exactly `{ "maxMembers": number }`.
- Serialize capacity changes with joins on the room row. Reject a new limit below the current member count; never remove members to satisfy a lower limit.
- Enforce the configured limit for both reusable-link and recipient-targeted invitation joins. Repeated redemption by an existing member remains idempotent.
- Keep 50 as the upper bound; larger public-room capacity needs separate load and operating-cost validation.

## Consequences

Owners can set rooms for groups of 2–50 people, and invitation joins use that setting server-side. Migration 0021 is applied to the isolated verification database. PostgreSQL and browser behavior require verification when local database infrastructure is available; desktop source parity remains subject to its uncompiled dependency state.
