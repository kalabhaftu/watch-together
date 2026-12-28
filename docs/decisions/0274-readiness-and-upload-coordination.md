# 0274 Readiness and upload coordination

API readiness checks PostgreSQL and, when Redis is configured, the rate limiter's Redis connection and script access. Liveness remains independent of dependencies. A Redis failure makes readiness unavailable because authentication rate limiting fails closed in that configuration.

Upload finalization uses a PostgreSQL advisory transaction lock per upload to coordinate API replicas. The worker processes one completion at a time per API instance. It holds a pool connection during assembly while existing storage operations use their normal connections. A database connection loss can release the lock during filesystem work, so multi-replica crash recovery needs runtime verification.
