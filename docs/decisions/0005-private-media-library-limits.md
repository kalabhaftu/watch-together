# ADR 0005: Private media library limits

Date: 2026-12-03
Status: proposed baseline; an initial storage-only cost model favors R2 provisionally, but no provider or deployment has been selected.

## Context

The master brief requires explicit-consent uploads, progress, resumable multipart transfer, cancellation, file validation, private storage, metadata extraction, optional transcoding, subtitles, thumbnails, user deletion, signed URLs and per-user storage limits. Watchlist URLs remain metadata links; the API must not fetch them. The project has no object-storage provider, media worker or deployed cost measurements.

Storage and transcoding are costly infrastructure resources. Every account should receive the same baseline limits; there will be no paid-only media-library tier. The figures below are a proposed first-release ceiling, not a promise of unlimited free storage or streaming.

## Proposed baseline

- Allow up to **10 GiB per account** for uploaded source files and all derived media combined. Count in-progress reservations, originals, HLS renditions, subtitles and thumbnails against the same quota.
- Limit an individual source file to **2 GiB**. Reject unsupported media from a verified container/codec allowlist after inspecting its actual bytes; filename extensions and client MIME types are hints only.
- Allow at most **two active upload sessions per account**. Reserve quota before issuing upload credentials, require a checksum and verify actual object size before accepting completion. Abort incomplete multipart sessions after **24 hours**.
- Allow one active processing job and at most two queued jobs per account. Start with one global worker slot per deployment and make the limit configurable. Reserve derived-output capacity before enqueueing; stop a job if it exceeds its reservation or configured CPU, memory, temporary-disk or wall-time limit.
- Keep originals and completed library items until the user deletes them. Delete temporary and failed output artifacts automatically; cancel active jobs and remove all source and rendition objects after an owner-requested deletion. Expire abandoned upload sessions and orphaned multipart parts after 24 hours.
- Keep the bucket private and use generated opaque object keys. Upload bytes go directly from the client to signed object-storage URLs; neither Next.js nor the API relays file bodies. Signed URLs are narrowly scoped, short-lived and issued only after server-side ownership or current room-membership checks.
- A personal library asset is private by default. Sharing it with a room requires an explicit user action and creates a room-scoped reference; it does not transfer ownership. Removing a room reference or losing room access revokes playback authorization without deleting the owner's asset.
- Never upload a local file automatically, and never download watchlist or third-party URLs into the library. Use a sandboxed, unprivileged media worker with network access disabled for probing and transcoding. Keep isolated-browser workers separate from media-processing workers.
- Web is the first upload client. Desktop and Android consume the same API and storage contracts after the web flow and worker lifecycle are stable.

## Required contracts and lifecycle

The first API slice should create an upload reservation, report permitted part sizes, complete or cancel the multipart upload, list an owner's assets, expose processing state, and request deletion. Every mutation is authenticated, origin-checked for browser cookie requests, idempotent where retries can create duplicate work, and authorized against the asset owner. A later room-sharing contract grants current room members time-limited playback access without exposing raw storage keys.

Store upload reservations and processing jobs durably. Use database transactions to reserve quota, persist job state and enforce per-account concurrency. Object-store completion and deletion are asynchronous boundaries; retries must be safe, and reconciliation must remove orphaned multipart uploads and objects. Emit progress from persisted job state so clients can reconnect and resume status polling.

The initial storage-only comparison is recorded in [`docs/COSTS.md`](../COSTS.md). R2 Standard is the provisional candidate for a stream-heavy workload because its listed Internet egress has no fee; Backblaze B2 is cheaper for storage alone when monthly egress remains within its included allowance. These are not provider or deployment selections. Cloudflare documents S3 multipart upload operations, presigned single-operation GET/HEAD/PUT/DELETE URLs, and browser CORS configuration separately. A browser design could keep multipart creation/completion in the API and sign each `UploadPart` PUT, but the exact end-to-end flow is not shown in the provider examples and must be proved with a real bucket and browser before implementation. Presigned URLs are bearer tokens and use the S3 API hostname; the private HLS design must protect manifests, variant playlists and segments while preserving range requests and refresh behavior. An authenticated Worker or API path is a possible design, not a selection. Before implementation, also prove resumability and deletion behavior; then measure FFmpeg worker CPU, memory and temporary disk, API/database/queue hosting, region latency, and expected playback traffic. Adjust the limits to a measured service budget before rollout.

## Consequences

Upload, storage and processing are not implemented by this decision. The limits are candidates for the first implementation and must be configurable and documented. No storage service, worker dependency, deployment or cost estimate is selected here. The shared-browser feature remains separately disabled until its network isolation and session quotas are designed and tested.
