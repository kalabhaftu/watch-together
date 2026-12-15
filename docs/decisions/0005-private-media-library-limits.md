# ADR 0005: Private media library limits

Date: 2026-12-03
Status: accepted for the first upload implementation: persistent local filesystem storage on one API process per volume. An S3-compatible provider remains unselected.

## Context

The master brief requires explicit-consent uploads, progress, resumable multipart transfer, cancellation, file validation, private storage, metadata extraction, optional transcoding, subtitles, thumbnails, user deletion, signed URLs and per-user storage limits. Watchlist URLs remain metadata links; the API must not fetch them. The project has no object-storage provider, media worker or deployed cost measurements.

For the first working upload slice, use a private persistent filesystem adapter behind a storage service boundary. Stream 4 MiB chunks through the API into generated owner-scoped keys, verify each chunk and the assembled file with SHA-256, and serve downloads only after checking the current owner. This supports local development and an initial single-process VPS API without provider credentials or a storage SDK. Configure `MEDIA_STORAGE_PATH` outside the public web root and back it with persistent disk. The process-local upload lock means multiple API processes must not share this storage driver, even on one host; ephemeral serverless filesystems are also unsuitable. Vercel documents a default 4.5 MB request and response limit, so the 4 MiB chunks fit its request limit, but large file downloads must be served outside those functions or use a later object-storage driver ([Vercel Function limits](https://vercel.com/docs/functions/limitations)). Keep object storage as a later adapter so a measured deployment can move to S3-compatible storage without changing library contracts.

Storage and transcoding are costly infrastructure resources. Every account should receive the same baseline limits; there will be no paid-only media-library tier. The figures below are a proposed first-release ceiling, not a promise of unlimited free storage or streaming.

## Proposed baseline

- Allow up to **10 GiB per account** for uploaded source files and all derived media combined. Count in-progress reservations, originals, HLS renditions, subtitles and thumbnails against the same quota.
- Per-account quotas do not cap aggregate deployment usage. Before public rollout, configure an aggregate storage budget/admission limit and monitoring for the persistent volume; a full volume can interrupt uploads for every account.
- Limit an individual source file to **2 GiB**. Reject unsupported media from a verified container/codec allowlist after inspecting its actual bytes; filename extensions and client MIME types are hints only.
- Allow at most **two active upload sessions per account**. Reserve quota before issuing upload credentials, require a checksum and verify actual object size before accepting completion. Abort incomplete multipart sessions after **24 hours**.
- Allow one active processing job and at most two queued jobs per account. Start with one global worker slot per deployment and make the limit configurable. Reserve derived-output capacity before enqueueing; stop a job if it exceeds its reservation or configured CPU, memory, temporary-disk or wall-time limit.
- Keep originals and completed library items until the user deletes them. Delete temporary and failed output artifacts automatically; cancel active jobs and remove all source and rendition objects after an owner-requested deletion. Expire abandoned upload sessions and orphaned multipart parts after 24 hours.
- Keep storage private and use generated opaque keys. The initial local driver streams upload chunks through the API and never serves files from a public path; a future remote object-storage driver should use narrowly scoped short-lived signed URLs after owner or current room-membership authorization.
- The 10 GiB account quota is logical. During completion the API assembles a full source file while retaining its chunks; with two maximum-size active uploads, temporary disk use can exceed the reserved quota by up to 4 GiB. Size the persistent volume with this headroom and monitor free space. The API verifies hashes during upload/assembly but does not hash every file again on download, so later at-rest corruption is not detected by the current path.
- A personal library asset is private by default. Sharing it with a room requires an explicit user action and creates a room-scoped reference; it does not transfer ownership. Removing a room reference or losing room access revokes playback authorization without deleting the owner's asset.
- Never upload a local file automatically, and never download watchlist or third-party URLs into the library. Use a sandboxed, unprivileged media worker with network access disabled for probing and transcoding. Keep isolated-browser workers separate from media-processing workers.
- Web is the first upload client. Desktop and Android consume the same API and storage contracts after the web flow and worker lifecycle are stable.
- Until the media worker is available, the library stores and returns the original private file only. It does not claim codec inspection, thumbnails, subtitles, HLS renditions, or synchronized room playback for uploaded assets.

## Required contracts and lifecycle

The first API slice creates an upload reservation, reports permitted part sizes, completes or cancels the multipart upload, lists an owner's assets, and requests deletion. Every mutation is authenticated, origin-checked for browser cookie requests, idempotent where retries can create duplicate work, and authorized against the asset owner. A later room-sharing contract grants current room members time-limited playback access without exposing raw storage keys.

Store upload reservations and processing jobs durably. Use database transactions to reserve quota, persist job state and enforce per-account concurrency. Object-store completion and deletion are asynchronous boundaries; retries must be safe, and reconciliation must remove orphaned multipart uploads and objects. Emit progress from persisted job state so clients can reconnect and resume status polling.

The first local-filesystem completion worker persists `uploading`, `processing`, or `failed` plus a classified recoverable error in the upload session. Completion requests enqueue FIFO work into one worker slot per API process; startup and periodic recovery requeue persisted processing sessions. Assembly streams parts to disk while checking each part and hashing the complete file. Source parts remain until the asset row is committed, then reconciliation can clean up an orphaned upload directory after interruption. Web and Tauri use short status requests with bounded polling delays. This provides durable lifecycle state but not byte-level assembly progress, distributed queue coordination, or multi-instance safety. Keep one API process per persistent volume until a shared worker/lease mechanism is selected and verified. Migrations 0045–0046 add the state/error fields and recovery index; they are generated but not yet applied to the isolated verification database.

The initial storage-only comparison is recorded in [`docs/COSTS.md`](../COSTS.md). R2 and Backblaze B2 remain candidates for a later object-storage driver; neither provider nor production deployment has been selected. The limits remain proposed cost ceilings and must be measured against actual disk, network, worker, and playback usage before rollout.

## Consequences

The filesystem-backed upload control plane is the first implementation target. The limits must be configurable and documented; per-account quota accounting, aggregate capacity admission, streaming integrity, deletion recovery, disk headroom, and persistent-volume behavior need database and runtime verification. No cloud storage provider, worker dependency, deployment, or cost estimate is selected. The shared-browser feature remains separately disabled until its network isolation and session quotas are designed and tested.
