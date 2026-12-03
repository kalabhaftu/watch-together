# ADR 0007: Private watch history

Date: 2026-12-01
Status: accepted; migration and client behavior remain unverified.

## Context

The product brief calls for watch history and recently watched media. Playback URLs and activity can be sensitive, so history must not be exposed to friends or room members. Shared room playback also does not prove that each member loaded the media locally.

## Decision

- Record history for the signed-in user only after the client explicitly loads a source on that device and the browser reports media metadata.
- Store one latest-history row per account and canonical source URL, including title, duration and last position. Repeated playback updates that row instead of creating duplicates.
- Scope every list and delete operation to the authenticated account. Allow removing one row or clearing the whole history; retain at most the newest 500 items per account.
- Keep the source URL private to the account. The API validates and stores the URL but never fetches or proxies it; opening it remains an explicit user action.

## Consequences

An authenticated client can record its own history; the server cannot prove that a UI click occurred. Source URLs may contain sensitive query parameters and are stored in recoverable form, similar to personal watchlist URLs. Users can remove entries or clear history. Account deletion removes these private rows while retaining shared messages and room history under an anonymized tombstone (ADR 0044). Migration application, ownership enforcement, client load/progress behavior and deletion remain to be verified against PostgreSQL and the browser.
