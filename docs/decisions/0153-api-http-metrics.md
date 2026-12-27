# API HTTP metrics

## Decision

The API records completed HTTP responses in a five-minute rolling window per process. The restricted `GET /admin/http-metrics` endpoint reports request counts, client and server errors, mean latency, a histogram-derived p95 upper bound, and the 20 busiest route templates. Unmatched routes and unrecognized methods are grouped. No request URLs, query strings, account identifiers or payloads are retained.

The route map and latency buckets are bounded. Metrics reset on process restart and do not aggregate across replicas. Long-lived responses appear when they finish. A null p95 means no samples or a p95 above the largest 5,000 ms bucket.

## Verification

API TypeScript and compilation passed. Live authorization, hook behavior and production overhead remain unverified. The endpoint is not exposed in the Web interface.
