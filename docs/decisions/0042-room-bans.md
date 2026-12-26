# ADR 0042: Owner-managed room bans

Date: 2026-12-03
Status: accepted; web/API source and migration are implemented, PostgreSQL and browser behavior remain unverified.

## Context

Room owners could remove current members, but removal was intentionally not a ban. A removed account could rejoin through a still-valid reusable invitation. Owners need a durable way to restrict a specific account without revoking the reusable link for everyone else.

## Decision

- Add owner-only room ban list, ban, and unban operations. A ban has no automatic expiry; a current room owner must explicitly unban the account.
- Store active bans by `(roomId, userId)`. Ban and unban actions are recorded in room activity with the acting owner and target account.
- Persist the ban and, if the account is a current member, remove membership, clear matching presence and room-mention alerts, revoke pending targeted invitations, and retain message history in the room-first transaction. After commit, revoke local room event streams and request LiveKit participant disconnection outside the database lock. A provider failure returns an error that says the ban was saved; the owner can retry the idempotent disconnect from the ban list.
- Check bans before password work where possible and again inside the room-locked reusable-link and targeted-invitation join transactions. This serializes invitation redemption with ban/unban changes.
- Keep ordinary member removal separate. A reusable link stays active for other people; a banned account cannot redeem it until unbanned. Unbanning does not itself join the account or send an invitation.
- Keep the ban page response and cursor validator in `packages/contracts/room-bans.ts`; keep API ban authorization, persistence and cleanup in focused room modules, and web state, transport, and presentation in separate modules.

## Consequences and limits

Migration 0031 is applied to the isolated verification database. API/web typechecks, production builds, Drizzle consistency, Rust formatting, offline Cargo metadata, desktop TypeScript syntax, and diff checks pass; no tests were run. PostgreSQL lock behavior, LiveKit disconnection, browser interactions, and Tauri compilation/runtime remain unverified. Event-stream revocation is process-local; a stream on another API process may continue until its membership recheck (up to 30 seconds). A LiveKit outage can leave an active media participant connected until a repeated disconnect request succeeds or the participant disconnects. Web and desktop ban-management source is implemented; Android remains open. There is no ban reason, expiry, or appeal workflow.
