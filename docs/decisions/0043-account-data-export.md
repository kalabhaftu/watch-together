# ADR 0043: Bounded account data export

Date: 2026-12-03
Status: accepted; web/API source and build checks pass, PostgreSQL and browser behavior remain unverified.

## Context

Account data is stored across auth, profile, social, room, watchlist/history, and notification tables. The master product brief requires account data export. The output includes private content and source URLs, so it must be owner-scoped, complete within explicit bounds, and protected from caching.

## Decision

- Expose authenticated `GET /auth/export`. Resolve the account from the hashed active session cookie; the web client downloads through a same-origin proxy that validates the complete shared DTO before returning an attachment.
- Read the active session and all account-owned collections in one read-only PostgreSQL `REPEATABLE READ` transaction. Use stable, bounded 100-row pages so concurrent changes do not shift rows between pages.
- Export profile/settings, session timestamps, social relationship data, authored direct and room messages, reactions, room membership and relevant activity/invitations, personal watchlist/history, and notification settings/records. Include counterpart IDs only where needed to describe a relationship. Do not export passwords, challenge data, raw session IDs/tokens, invite bearer material, push credentials, peer profiles, or another user's message content.
- Return one versioned JSON artifact. Limit each collection to 1,000 records, all collections together to 10,000 records, and serialized JSON to 12 MiB. Exceeding a limit returns 413 and creates no partial artifact.
- Set private no-store and nosniff headers at the API and web proxy. Warn the user that authored message text and media source URLs may contain sensitive information.

## Consequences and limits

The web/API sources are modular by transport, contract, collector domain, download state, and presentation. API/web typechecks, API build, Next production build, and diff checks passed; no tests or migration were added. PostgreSQL transaction behavior, same-account authorization, browser download behavior, and the exact over-limit cases remain unverified. Account deletion remains a separate product decision because existing cascades can remove shared conversations or owned rooms.
