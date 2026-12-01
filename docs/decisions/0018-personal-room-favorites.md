# ADR 0018: Per-member favorite rooms

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

Members may belong to several private rooms and need a quick way to pin the rooms they return to most. A favorite is personal organization state; it should not change room permissions or appear to other members.

## Decision

- Store `is_favorite` on each `room_members` row, defaulting to `false`. Each member can favorite or unfavorite a room independently.
- Expose the current member's `isFavorite` value in that member's room list and room summary only. Do not include it in member lists or room activity.
- Let any current member update the value with `PATCH /rooms/:id/favorite` and exactly `{favorite:boolean}`. Return the updated room summary.
- Sort the signed-in member's room list with favorites first, then newest rooms first.
- Share the TypeScript room-summary wire type and response validator between web and Tauri under `packages/contracts`; keep the API's database model in the NestJS domain layer.

## Consequences

Favorites remain private to the member and do not affect room state, invitations, playback, or membership. Migration 0024 adds the default-false column and must be applied before PostgreSQL behavior can be verified. The desktop build/runtime and browser interactions remain separately unverified.
