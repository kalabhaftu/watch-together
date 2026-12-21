# ADR 0076: Guest identity ladder

## Context

Watch had two separate no-account paths. Invite-link viewers redeemed opt-in room invitations into a cookie-scoped, playback-only guest session with no user row. Separate temporary “anonymous” accounts created a `users` row with nullable email/password and used most signed-in account features, but were named separately and could not become registered accounts without abandoning the temporary identity. The product needs one Guest concept with a progressive path from invite-link viewing to a guest account to a registered account, without weakening server-side authorization or losing state.

## Decision

Use one Guest concept with three states:

1. **Invite-link guest** — `/guest-room/[id]` with a separate HttpOnly room cookie, no user row, room-scoped playback only, expiry/revocation and capacity counting. This storage model is unchanged.
2. **Guest account** — a `users` row with `is_guest = true`, nullable email/password, and a generated `guest_<hex>` username. Guest accounts retain the prior temporary-account lifecycle, rate limits, 30-day session, and 30-day creation lifetime, plus explicit **Clear account** in settings. They retain anti-abuse restrictions: social eligibility requires `is_guest = false` and a verified email, so guest accounts never appear in friend search, friend requests, friendships or DMs. Guest account capability and invite-link capability remain separate authorization checks.
3. **Registered account** — verified email/password account.

Rename the temporary account terminology throughout the API, Web, shared contracts, database and source file names: `isAnonymous` to `isGuest`, `is_anonymous` to `is_guest`, `/auth/anonymous` to `/auth/guest`, and `anon_<hex>` to `guest_<hex>`. Web proxy action `guest` supports `POST` create, `PATCH` upgrade and `DELETE` clear. Add migration `0055` renaming only the stored column; applied migration `0054` is not rewritten.

The landing page offers **Continue as guest** as the frictionless default that starts a temporary guest account. `/login` retains an explicit guest entry, and `/join` offers **Watch with this link** first, then **Continue with a guest account** and sign-in. Invite-link viewers watch first; an account-required action opens a prompt that keeps polling/playback mounted and offers **Continue with a guest account**, **Sign in**, or **Keep watching as invite guest**. Choosing the guest account creates it idempotently if needed, promotes the room seat via `POST /room-guest/:id/promote` using both the guest-room cookie and the account session cookie, clears the link-only guest cookie, and opens the room. Choosing sign-in uses the same promotion after login and can still cancel back to link viewing.

Promotion is an atomic API transaction that locks the room and account, verifies the current invite grant, locks/bans/membership limit, and room capacity, converts the single guest seat into room membership without double counting, deletes the guest session row, and returns the room summary while clearing the guest cookie. Invite-link-only state never becomes a `users` row; the link guest identity is not merged.

In-place upgrade uses `PATCH /auth/guest` with exactly `{email, password}`. The existing user row is converted (`is_guest = false`, email and password set, `email_verified_at = null`), preserving user ID, rooms, memberships, history and watchlist, and a verification challenge is issued. Existing session stays valid during verification. Until verified, the pending upgraded account can use settings/export and normal account session features but is excluded from social search/requests/friendships/DMs, profile-photo upload, friend-facing visibility, new logins and account deletion. After verification it behaves as a registered account.

## Consequences and limitations

- Migration `0055` was applied to the local `watch` preview database on 2026-12-21 and must be applied before running a build expecting `is_guest`; migration `0054` remains the previous applied migration and `0053` remains required for invite-link guests. The database constraint is automatically updated by PostgreSQL when the column is renamed.
- Guest accounts still have a 30-day lifetime; automatic expiry and clearing rooms still owned with other members remain lifecycle limitations requiring ownership transfer or support handling.
- Pending upgraded accounts cannot clear the temporary account or delete it until email verification; they can sign out and use the verification/resend flow.
- Guest promotion requires both cookies and same-origin browser writes; promotion does not work if the invitation expired, was revoked, or the room is locked/full.
- Local HTTP smoke tests covered guest creation/settings, in-place upgrade + pending restrictions (friend search/requests, password login, profile-photo removal, deletion), verification, clear/delete, invite-link join/view and atomic promotion. Interactive browser/Tauri layouts, email-provider delivery, expired/revoked/locked/full invitation conflicts, expiry/owned-room cleanup and rate limits remain runtime-unverified. No tests were added.
