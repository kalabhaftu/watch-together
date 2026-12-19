# ADR 0007: Private watch history

Date: 2026-12-01
Status: accepted; migration and client behavior remain unverified.

## Context

The product brief calls for watch history and recently watched media. Playback URLs and activity can be sensitive, so history must not be exposed to friends or room members. Shared room playback also does not prove that each member loaded the media locally.

## Decision

- Record history for the signed-in user only after the client explicitly loads a source on that device and its local player reports usable metadata. For the official YouTube iframe, wait for explicit load, ready state, and a positive duration from the IFrame API; read progress through its player API rather than inspecting the cross-origin iframe.
- Store one latest-history row per account and canonical source URL, including title, duration and last position. Repeated playback updates that row instead of creating duplicates.
- Scope every list and delete operation to the authenticated account. Allow removing one row or clearing the whole history; retain at most the newest 500 items per account.
- Include the recording session's expected account ID in Web and Tauri writes. Before persisting, the API compares it with the current authenticated account and rejects mismatches, so a cookie or account switch cannot reassign an active session's progress.
- Keep the source URL private to the account. The API validates and stores the URL but never fetches or proxies it; opening it remains an explicit user action. For YouTube, store a canonical watch URL built only from the validated video ID so room-link tracking parameters are not copied into history.

## Consequences

An authenticated client can record its own history; the server cannot prove that a UI click occurred. Non-YouTube source URLs may contain sensitive query parameters and are stored in recoverable form, similar to personal watchlist URLs. Users can remove entries or clear history. Account deletion removes these private rows while retaining shared messages and room history under an anonymized tombstone (ADR 0044). YouTube progress checkpoints run every 60 seconds while playing and on pause/end. A final source-exit checkpoint is best effort when a forced-save interval applies or a request is still in flight; the client does not defer writes beyond a closed recorder session. Migration 0015 is applied to the isolated verification database; ownership, browser/player behavior, YouTube provider behavior and deletion still need runtime verification.
