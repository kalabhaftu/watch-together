# ADR 0064: Private media thumbnails

Date: 2026-12-17
Status: implemented in source; migration and runtime verification remain pending.

## Context

The media-processing roadmap requires a private thumbnail for uploaded video assets. Processing already runs in a network-disabled FFmpeg container and the trusted worker owns derived storage, quota reservations, and attempt fencing.

## Decision

- Generate one JPEG poster frame for video assets in the isolated processor, capped at 640 pixels per dimension and 1 MiB. Preserve aspect ratio and use a deterministic early frame rather than scanning the complete video.
- Include thumbnail bytes in the existing per-asset derived-byte limit and active output reservation. A missing or unsupported thumbnail does not expose a public file or leak processor paths; processing can still complete with `thumbnail: null`.
- Store `thumbnail.jpg` beside the private HLS profile directories under the generated owner/asset rendition root. The attempt marker and resumable promotion apply to the thumbnail as well as HLS output.
- Serve thumbnails through the authenticated owner-scoped API route with private no-store caching. The Web library requests them lazily only when metadata says a thumbnail is available.

## Consequences

Migration 0049 records thumbnail dimensions and bytes with the existing media metadata. Asset deletion and reconciliation remove the thumbnail together with HLS output. The processor output, quota accounting, persistent-volume behavior, owner authorization, and browser loading still require isolated PostgreSQL/Redis, Docker, and runtime verification.
