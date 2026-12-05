# ADR 0059: Reopen private library playback from watch history

## Status

Accepted

## Context

The owner-only Web media library can play an uploaded video locally in the browser. The account watch history already stores the canonical source URL and progress, but its existing action opens ordinary sources in a new tab. A private asset should reopen in the authenticated library player without storing a filesystem path, stream URL, or temporary credential in history.

## Decision

Record the exact same-origin `/media-library/playback/<asset-uuid>` page route as the history source for private library playback. Treat a history entry as an internal library link only when its URL has the current app origin, exactly matches that route, and has no query or fragment. All other history sources retain their external-link behavior. Playback continues through the existing owner-authorized, no-store media route, which rechecks access when bytes are requested.

The shared Web history recorder lives in the watch-history feature and is reused by room playback. The player waits for metadata and library title resolution before recording, then saves progress periodically and on pause/end. A private-library history action may append one bounded `positionMs` query parameter derived from the row's saved progress. The page accepts only a single positive safe integer within the media-time bound and seeks only when it is before the loaded video's duration. Invalid, repeated, oversized, and out-of-duration values are ignored. Playback still begins only after the user presses the video controls; the recorder always saves the query-free page route. API authorization, history schema, and migrations do not change.

## Consequences

Deleted or inaccessible assets can leave history rows whose player route no longer resolves; the owner can still remove those rows through existing history controls. Browser and PostgreSQL behavior require runtime verification. Tauri continues to keep its separate history implementation and does not gain private-library playback in this decision.
