# ADR 0011: Owner removal of current room members

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

Private rooms need an owner control to remove a participant who should no longer be in the current room. The existing room roles are only `owner` and `member`; the product has no ban or moderator model. Reusable bearer links are intentionally available for inviting guests outside the friend graph.

## Decision

- Add an authenticated `DELETE /rooms/:roomId/members/:memberId` route that returns 204. Require the actor to be both the room owner ID and current owner member, and allow removal only of another current non-owner member. Lock the room row while checking and changing membership.
- Treat this as current-membership removal, not a ban. Do not add a ban table or revoke all reusable links. A removed person with a still-valid bearer link may rejoin.
- In the same transaction, remove the membership, clear that user's room mention alert and room presence when it points to the removed room, revoke pending targeted invitations for that room/user and delete their invitation alerts, and update the room timestamp. Preserve chat history.
- After commit, revoke the removed user's active room-event subscriptions. The web proxy requires a same-origin bodyless write and normalizes only upstream 204 as success. Tauri uses a focused native HTTP command and owner-only UI control.
- Keep owner controls hidden for the owner row. Client member lists/counts change only after server success.

## Consequences

The API and web/Tauri source can remove a current non-owner member and clean up room-scoped access state without changing the schema. A valid reusable invitation can still be used to rejoin; preventing that requires a separate ban policy and new data model. PostgreSQL permissions, alert/invitation/presence cleanup, event revocation, browser behavior, and desktop UI/native build/runtime remain unverified.
