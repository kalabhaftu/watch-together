# 0096 Desktop guest and queue parity

## Decision

The Tauri client supports temporary guest accounts, account upgrades, email verification reminders and status refresh, and clearing a guest account with local outbox cleanup. Invite guests use the separate room-guest session and can watch eligible sources before choosing to sign in or start an account. Promotion preserves the seat through the existing API. Room owners can explicitly enable guest viewing when creating an invite; the default remains off.

The desktop queue lets the room owner select a playable item using the existing revision-checked endpoint. Catalog links remain metadata-only. Platform administration remains Web-only.

Owners can configure invitation expiry and use limits within API bounds. The queue supports moving items up or down with the queue revision and refreshes after conflicts. A room picker exposes the existing screening workflows from the room directory.

## Limits

Desktop API cookies are held in process memory. Guest accounts cannot be recovered after closing the app unless the user upgrades and verifies an email first. Verify native cookie handling, guest expiry and revocation, invite promotion, password prompts, playback and local cleanup in a native runtime. Verify queue selection and concurrent revision conflicts there as well. TypeScript and offline Cargo checks cover compilation only.
