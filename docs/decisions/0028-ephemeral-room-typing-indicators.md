# ADR 0028: Ephemeral room chat typing indicators

Date: 2026-12-02
Status: accepted.

## Context

Room chat uses authenticated, member-scoped history and a transient SSE stream. Typing feedback can make conversations feel responsive, but draft text must remain private and typing state should not become stored room history.

## Decision

- Send only a boolean start/stop state through an authenticated same-origin route; never send or persist the draft.
- Recheck room membership for each update and cap updates at 60 per account per minute in each API process.
- Honor `showPresenceToFriends`: when disabled, do not broadcast that account's typing state to room members.
- Include only the sender's public username/display name and transient state in the SSE event. Exclude self and anyone blocked in either direction; excluded IDs stay server-side.
- The web composer sends a start on the first nonblank edit, refreshes active state every 3 seconds, stops after 2.5 seconds idle or on blur/send/disable/unmount, and expires received indicators locally after 6 seconds.
- Keep typing state in the existing in-memory room event hub. It is best-effort and not delivered across API replicas.

## Consequences

Room members see a short-lived typing indicator without draft content or database writes. A missed stop event clears locally after the timeout. The rate limit and event hub are process-local; a block change racing with event delivery or another API replica is not coordinated. Browser, PostgreSQL-independent authorization, and screen-reader behavior still require runtime verification.
