# Multiple audio tracks in processed HLS

## Decision

For sources with multiple audio streams, the processor creates up to four separate AAC audio playlists beside the lowest selected video rendition. Video variants reference the shared audio group in the master playlist. Sources with zero or one audio stream retain the existing muxed format. Audio metadata uses bounded, sanitized language and title values.

The worker validates the inventory, playlist references, file counts and byte totals before promotion. Migration 0085 adds the optional inventory to rendition records. The API validates stored metadata and authorizes each playlist, initialization file and segment against the selected rendition and the requesting account or room membership. Web proxies allow the same bounded filenames.

Deploy the migration before the updated API and worker, then update the processor and Web. Existing renditions remain readable and keep their original audio. Previously processed assets require reprocessing to gain alternate tracks. Streams beyond the first four are omitted.

## Verification

API, processor, worker and Web TypeScript checks passed, along with the API build and Drizzle consistency check. Live FFmpeg processing, PostgreSQL migration application, playback, audio switching and device compatibility remain unverified.
