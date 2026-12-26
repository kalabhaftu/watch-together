# Administrative health and storage limits

## Decision

The Web administration area exposes database readiness, a bounded Redis queue connectivity check and counts of tracked processing jobs. The queue check does not establish worker liveness. A failed database or authorization check prevents access to the report.

An allowlisted, verified, non-guest administrator can set a service-wide private-media limit or restore the deployment cap. The deployment's `MEDIA_STORAGE_LIMIT_BYTES` remains the hard maximum. In development only, an absent maximum permits an unlimited default. A zero override blocks storage reservations that would exceed zero. Lowering a limit does not delete existing files. Changes require a reason and the current revision, and are recorded in a database audit table.

API writers and the media worker take the same PostgreSQL advisory transaction lock before checking the effective policy. The worker includes message attachments in global usage. Configure the same hard cap on API and worker hosts. Apply migration 0072 before starting either updated process.

Shared-browser start requests are limited to six per authenticated account per minute using the existing process-local limiter. Multiple API replicas require shared rate-limit storage for a service-wide limit.

## Verification and limits

API, Web and media-worker typechecks and builds passed. Drizzle migration consistency passed. Live Redis availability, worker behavior under concurrent reservations, authorization, policy changes and audit persistence require verification in the target environment. No deployment was performed.
