# Cluster HTTP metrics

## Decision

The admin-only `GET /admin/http-metrics/cluster` endpoint aggregates completed HTTP responses across API replicas when Redis is configured. It reports counts, error counts, mean latency, a histogram-derived p95 upper bound and five one-minute intervals. The existing instance endpoint remains available and includes route templates.

Replicas collect ten-second buckets in memory and publish completed buckets asynchronously. Redis stores only bounded numeric counters, with expiring keys and retry markers. Requests never wait for Redis. No URLs, route parameters, account identifiers or payloads are published. Cluster results omit per-route rankings.

Aggregation is best effort. Publication can lag by a flush interval or longer during an outage, and a process crash can lose unpublished data. The endpoint excludes the current ten-second bucket. Replicas and Redis should have synchronized clocks. Old buckets expire, and the bounded local retry queue discards data outside its retention limits. Without Redis, or when Redis cannot be read, the cluster endpoint returns 503.

## Verification

API typechecking and compilation passed. Live Redis aggregation, failover, clock adjustment, authorization and overhead remain unverified.
