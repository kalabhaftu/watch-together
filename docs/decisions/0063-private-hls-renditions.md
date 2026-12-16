# ADR 0063: Private adaptive HLS renditions

Date: 2026-12-17
Status: accepted in source; migration and runtime verification remain pending.

## Context

The private media library now has durable metadata probing, but uploaded assets still play from their original files. The master brief requires adaptive HLS, isolated FFmpeg processing, quota accounting for derived files, and playback authorization that remains valid after room shares or account access change. The reference `watchparty` project has browser-side live HLS publishing and a short-lived Redis relay; that relay is ephemeral and does not provide durable uploaded-asset renditions.

## Decision

- Generate H.264/AAC fragmented-MP4 HLS variants at 240p, 480p, 720p, and 1080p, capped at the source height. Use six-second segments. Remux a compatible top rendition when possible; encode only the other required variants.
- Choose the lowest variants first within a bounded output budget. Reserve output bytes against both account and configured aggregate media limits before encoding, enforce the reservation in the processor, and replace the reservation with actual finalized bytes on commit. Release it on failure or cancellation.
- Keep output under generated owner/asset/profile keys. The coordinator exposes only an attempt-specific source hard link through a read-only input mount; the processor never mounts the full media root and exits after one job. The processor writes attempt-scoped output; the trusted coordinator validates playlists, filenames, segment counts, and byte totals, then copies files without following symlinks into bounded attempt staging on the media volume. A private attempt marker makes profile promotion resumable after worker restarts and prevents a later attempt from reusing stale asset-scoped files. This also supports separate IPC and media filesystems.
- Authorize every owner or room HLS manifest, variant playlist, and segment request against the current asset owner or current room membership and share. Serve through same-origin authenticated routes with private no-store caching; do not publish filesystem paths or unauthenticated segment URLs.
- Generate the master playlist from finalized rendition metadata. Keep original-file playback available when renditions are absent or no variant fits the output budget.

## Consequences

Migration 0048 stores actual derived bytes, active output reservations, and finalized rendition inventory. Asset deletion and reconciliation must remove rendition files and release their accounting. Attempt staging is bounded by the same logical output reservation, but physical storage temporarily holds both IPC output and its staged copy, so the media volume needs extra headroom. The Web client can use the pinned HLS.js dependency with native HLS fallback; room and personal playback share the same rendition format but retain distinct authorization routes. Output-size estimates and actual transcode behavior require runtime calibration with media fixtures, PostgreSQL, Redis, persistent storage, and the network-disabled Docker processor before enabling the feature in production.
