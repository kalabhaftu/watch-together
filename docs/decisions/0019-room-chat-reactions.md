# ADR 0019: Member-scoped room chat reactions

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

Room chat needs lightweight reactions that work across clients without adding a reaction identity feed or changing existing message payloads. Reaction access must follow current room membership and the existing pairwise block behavior.

## Decision

- Allow one reaction per member, message, and emoji from a fixed set: 👍, ❤️, 😂, 🎉, 😮, and 👀.
- Persist reaction rows in `room_message_reactions`, keyed by message, user, and emoji. Deleting a message or user cascades its reactions.
- Expose only an aggregate count from current room members and the current member's `reactedByMe` state. Do not expose reactor identities or timestamps; former members' saved rows do not contribute to visible counts.
- Require current room membership for reaction reads and writes. Writes also require an allowed browser origin and are rate-limited per user.
- Make reaction counts obey pairwise blocking for both the message author and reactors; do not return reaction data for a message hidden by the existing block rules.
- Batch reads for at most 50 message IDs. Return an empty reaction group for an accessible message with no reactions.
- Publish a transient `message-reactions` SSE wake-up after a changed write. Clients refresh the durable aggregate from the API, and visible-page polling recovers missed events.
- Keep the TypeScript response contract in `packages/contracts/room-reactions.ts` for web and native clients. Desktop and Android UI work follows the web/API slice.

## Consequences

Migration 0025 is applied to the isolated verification database. API and web source checks can establish type/shape consistency, but PostgreSQL permissions, browser interaction, and desktop/Android behavior remain unverified. The event hub remains process-local, so reaction wake-ups need shared pub/sub or a durable event path before multi-instance deployment.
