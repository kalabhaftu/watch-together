# ADR 0062: Isolated media metadata probing

Date: 2026-12-17
Status: accepted in source; migration and runtime verification remain pending.

## Context

The private library currently stores original files and only checks container signatures. The master brief requires server-side probing and eventually derived playback, but FFprobe/FFmpeg must not run inside the API process or receive user-supplied paths, URLs, or network access. Durable status must survive API restarts, be owner-scoped, and let users retry or cancel work.

## Decision

- Add a durable per-asset processing job and metadata record. Migration 0047 backfills non-tombstoned existing assets; new asset completion creates its job transactionally.
- Keep queue payloads limited to validated job/asset identifiers. PostgreSQL is authoritative for state, owner, attempt fencing, and metadata; BullMQ is the dispatch mechanism.
- Run a trusted coordinator separately from an untrusted FFprobe processor. The processor has no network, runs unprivileged with read-only source/inbox/cancel mounts, a writable outbox, bounded resources, and generated owner/asset paths. Exchange bounded JSON manifests/results through attempt-scoped IPC files. A persisted attempt ID fences stale results from retries.
- Expose authenticated owner-scoped status, retry, and cancellation through the API and same-origin Web proxy. The UI polls only while an active job is visible/expanded and validates server responses against the shared contract.
- Keep processing disabled by default (`MEDIA_PROCESSING_ENABLED=false`) and isolate Compose services under the `media-processing` profile. Configure the coordinator's Redis, database, IPC path, processor media path, and volumes deliberately before enabling it.
- This milestone probes basic video metadata only. It does not transcode, generate thumbnails, create HLS renditions, or provide processing progress beyond persisted status/stage. No third-party URL fetching or DRM bypass is allowed.

## Consequences

The API remains free of media-tool execution, and the processor can be denied network access at the container boundary. This requires PostgreSQL, Redis, shared IPC/media volumes, and an available Docker engine in local Compose; the isolated processor image installs FFmpeg during its build. Migration 0047 and all queue/IPC/container behavior are source-only until applied and exercised. Docker Desktop 29.10.2 is installed and can be started on demand, but it was stopped at the latest 2026-12-19 check; FFprobe is not installed on the host. The coordinator/processor deployment and failure recovery still need runtime verification before enabling processing in production.
