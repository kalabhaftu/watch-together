# ADR 0004: Personal and shared watchlists

Date: 2026-11-30
Status: accepted.

## Context

The master product brief calls for both private personal watchlists and shared room watchlists. They have different visibility and edit rules, so treating both as one list would make ownership and privacy harder to explain and enforce.

## Decision

- Personal entries belong to the signed-in account and are available through `GET/POST /watchlist` and `DELETE /watchlist/:itemId`.
- Shared entries belong to a room. Current room members can read and add; the author or room owner can remove.
- Personal and room lists use the same HTTPS media-source rules and plain-text title limits. The API stores metadata only and never fetches or proxies the source.
- Adding an entry does not load media. A client opens or plays a source only after a local user action.
- Apply resource limits consistently to free accounts: 250 personal entries per account, 100 shared entries per room, and 30 additions per user per hour per API process for each list type.
- Web is the first personal-watchlist client. Desktop and Android parity follow through their existing shared API clients.

## Consequences

Personal and shared entries remain independent and require separate authorization checks. URL storage does not establish that a source is playable or permitted; clients must present codec, availability and platform-access limitations honestly. Process-local rate limits will need shared coordination before deploying multiple API instances.
