# Media processing dispatch and process lifetime

PostgreSQL rejects the previous distinct-owner dispatch query because its ordering columns were not selected. The API now groups eligible jobs by owner and orders the groups by their earliest dispatch and creation times. The owner ID provides a stable tie breaker. This preserves the bounded batch and per-owner dispatch limits.

The isolated processor now continues polling after producing a result. Its previous loop returned after the first completed job, which could leave later work waiting until a container restart.

The staging Compose configuration separates the networked coordinator from the network-disabled processor. It mounts only the required paths and applies resource limits. Docker build and activation remain pending because the VPS lacks FFmpeg and the processor image requires a substantial package download.

The original and replacement SQL were checked against the staging PostgreSQL instance using read-only queries. The original returned SQLSTATE 42P10 and the replacement was accepted. API and worker TypeScript checks, a strict processor TypeScript check and Compose configuration validation passed. Actual transcoding, cancellation, quota handling and container isolation still require a staging run.

The corrected API was built on the VPS and activated through `zzzzzzzzzzzz-media-dispatch.conf`. API readiness returned 200 and Web readiness returned 204. The prior API override remains available. Processing stays disabled until the worker and processor images can be built and verified.
