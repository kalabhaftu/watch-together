# Performance

The admin-only endpoint at `/admin/http-metrics/cluster` aggregates completed responses across replicas when Redis is configured. It excludes the current ten-second bucket and can lag during outages. Only bounded numeric counters are published. Redis failure and overhead remain unverified. See [ADR 0161](decisions/0161-cluster-http-metrics.md).

No product performance measurements exist yet. Do not claim low-bandwidth optimization, startup targets, or playback quality before measuring them on named devices and network profiles.

When relevant clients and media functions are implemented, record the revision, device/OS/browser, room size, media type, network latency/loss/bandwidth, measurement tool, sample count and result. Track web transfer size and Core Web Vitals, API and database latency, socket event latency, reconnect time, playback drift, desktop startup/memory, Android startup/APK size/battery and media bandwidth. Define budgets from representative low-end devices and user experience needs, then add regression thresholds. Shared browser and media workers also require CPU, memory and concurrency limits.

The API exposes a restricted, per-instance five-minute HTTP metrics snapshot at `GET /admin/http-metrics`. It includes request counts, mean latency, error counts and a bucketed p95 upper bound for completed responses. No query strings, identifiers or payloads are retained. Metrics reset on restart and are not a replacement for a representative benchmark. See [ADR 0153](decisions/0153-api-http-metrics.md).

The response also includes five rolling 60-second intervals of request counts, errors and mean latency. See [ADR 0158](decisions/0158-http-metrics-time-series.md).
