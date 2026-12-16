# ADR 0061: Aggregate logical quota for private media storage

Date: 2026-12-16
Status: accepted in source; production limit configuration and database/runtime verification remain required.

## Context

Per-account media-library quotas do not bound how much private content all accounts can store on the shared persistent volume. The volume also stores profile photos. A fixed aggregate capacity cannot be selected safely before the VPS volume is known, and physical disk use temporarily exceeds logical stored bytes during upload assembly and file staging.

## Decision

- Configure the service-wide logical cap with `MEDIA_STORAGE_LIMIT_BYTES`, a positive safe integer in bytes. Production media writes return `503` when this limit is missing or invalid; development may leave it unset.
- Enforce the limit inside the database transaction for upload reservations, shared subtitle additions, and profile-photo saves. A PostgreSQL transaction-scoped advisory lock serializes these reservations across accounts and API processes; upload completion takes the same lock while moving bytes from a reservation row to a completed asset row.
- Count completed media bytes and subtitle bytes, unexpired or processing upload reservations, and committed profile-photo bytes. Profile-photo replacement counts only its net size change.
- Keep the existing 10 GiB per-account library quota and free-feature policy. The aggregate cap is independent of account pricing or tiers.
- Treat this as a logical-content limit. It does not count assembly copies, profile-photo staging files, orphaned files, filesystem metadata, or other disk overhead.

## Consequences and limits

No schema migration is needed. The database lock prevents cross-account reservation races when all writers share PostgreSQL, but it does not make the local filesystem safe for multiple API processes. Set the logical limit below the mounted volume capacity, reserve up to 2 GiB for one in-process upload assembly, allow additional space for staging and cleanup, and monitor free disk. Database concurrency, profile-photo replacement, volume headroom, and runtime behavior remain unverified. The local filesystem driver still requires one persistent API process per volume (ADR 0005).
