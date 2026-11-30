# Costs

The project has no deployed services or measured usage, so reliable monthly estimates cannot be given yet. Software that is open source is not the same as free hosting. Local development uses the planned PostgreSQL and Redis containers and does not require paid services once Docker is available.

Estimate a small two-person deployment only after choosing hosting regions and retention: include an always-reachable API, PostgreSQL backups, Redis if required, object storage and egress, LiveKit/TURN media relay bandwidth, domain and TLS, monitoring, email, and optional transcoding or isolated-browser workers. Video egress and TURN relay can dominate cost; shared browser and transcoding add compute cost. Never promise unlimited free streaming.

Before deployment, validate the proposed media-library ceilings in [ADR 0005](decisions/0005-private-media-library-limits.md) against provider costs, then implement and test room-size limits, upload/storage quotas, processing concurrency, browser idle shutdown, media bandwidth controls and cleanup. Record provider, region, pricing date, expected traffic, storage and media assumptions, free-tier limits and a self-hosted alternative for each estimate. The current limits are proposals; no cost estimate or free-hosting capacity has been verified.
