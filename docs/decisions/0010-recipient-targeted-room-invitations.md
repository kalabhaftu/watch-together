# ADR 0010: Recipient-targeted room invitations

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

Room owners can already create reusable bearer links. Those links must remain useful for guests or people outside the friend graph, but they do not identify a recipient and cannot provide a private accept/decline notification.

## Decision

- Keep reusable link records and redemption behavior separate from recipient-targeted invitations.
- Let a room owner invite one of their current friends. The API checks ownership, friendship, current membership, and both directions of the block relationship when creating the invitation.
- Store a pending invitation for a single recipient with a seven-day expiry and a unique pending invitation per room and recipient. Limit each room to 50 active invitations, each inviter to 100 active invitations, and each recipient inbox to 100; rate-limit each inviter to 30 creations per hour. The recipient must explicitly accept or decline it.
- Keep the actionable invitation inbox independent from notification read state and preferences. Turning off room-invitation alerts suppresses only the notification; it does not remove or hide the pending invitation from the inbox.
- Create the alert in the same transaction as the invitation when the recipient has enabled room-invitation alerts. Scope every list and action to the authenticated recipient. Accept checks the recipient, pending state, expiry, block state, and room/account capacity inside the transaction that adds membership.
- Resolve the invitation and remove its notification when accepted or declined. Blocking either participant revokes pending invitations between them and removes the recipient alerts in the block transaction. Preserve the reusable bearer-link flow unchanged.

## Consequences

The API and clients can show named room invites with explicit consent while preserving existing shareable links. The invitation table and inbox require a database migration. Notifications remain an optional alert layer over the invitation record; disabled preferences do not strand recipients. Multi-instance rate limiting and PostgreSQL/browser/Tauri runtime verification remain separate work.
