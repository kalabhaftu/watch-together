# Private library subtitle playback

## Decision

The owner can retrieve a saved subtitle from `GET /media-library/:assetId/subtitles/:subtitleId`. The API joins the track to its asset and active owner in one query. An unrelated account receives the same not-found response as a missing track. The read limit is 600 requests per hour per account and uses the shared limiter when Redis is configured.

The response is private, non-cacheable, text-only WebVTT. The Web proxy validates the content type and the 512 KiB limit before returning the track. The Web player offers an explicit saved-track selector. Android reads the same authenticated endpoint with a bounded stream and parses the cues for private playback. Desktop uses a revocable native playback capability and bounded authenticated requests for the video and saved tracks. See [ADR 0137](0137-desktop-private-library-playback.md). Local subtitle selection remains available on Android.

## Verification and limits

API and Web typechecks and the API build passed. The offline Android debug build and lint passed with zero errors and 49 warnings. No database migration was needed. Browser rendering, live owner isolation, and playback on a physical Android device remain unverified.
