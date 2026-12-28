# Performance

The admin-only endpoint at `/admin/http-metrics/cluster` aggregates completed responses across replicas when Redis is configured. It excludes the current ten-second bucket and can lag during outages. Only bounded numeric counters are published. Redis failure and overhead remain unverified. See [ADR 0161](decisions/0161-cluster-http-metrics.md).

No representative device or network performance measurements exist yet. Do not claim startup targets or playback quality before measuring them on named devices and network profiles.

When relevant clients and media functions are implemented, record the revision, device/OS/browser, room size, media type, network latency/loss/bandwidth, measurement tool, sample count and result. Track web transfer size and Core Web Vitals, API and database latency, socket event latency, reconnect time, playback drift, desktop startup/memory, Android startup/APK size/battery and media bandwidth. Define budgets from representative low-end devices and user experience needs, then add regression thresholds. Shared browser and media workers also require CPU, memory and concurrency limits.

The API exposes a restricted, per-instance five-minute HTTP metrics snapshot at `GET /admin/http-metrics`. It includes request counts, mean latency, error counts and a bucketed p95 upper bound for completed responses. No query strings, identifiers or payloads are retained. Metrics reset on restart and are not a replacement for a representative benchmark. See [ADR 0153](decisions/0153-api-http-metrics.md).

The response also includes five rolling 60-second intervals of request counts, errors and mean latency. See [ADR 0158](decisions/0158-http-metrics-time-series.md).


## Web asset budgets

After a production Web build, run `node scripts/web-asset-budget.mjs` to report the sum of individually gzipped JavaScript and CSS assets referenced by the generated HTML. Run with `--check` to enforce the route budgets in `scripts/web-asset-budgets.json`. The Web CI build runs the check.

A local Next build on Windows produced these initial measurements in bytes. The exact source revision of that build was not recorded. The budgets include approximately 10 to 15 percent headroom, rounded up.

| Route | JavaScript gzip | CSS gzip | JavaScript budget | CSS budget |
| --- | ---: | ---: | ---: | ---: |
| /home | 216102 | 29966 | 240000 | 34000 |
| /login | 194567 | 30972 | 215000 | 35000 |
| /media-library | 231100 | 32798 | 255000 | 37000 |
| /notifications | 215615 | 29966 | 240000 | 34000 |

This measures referenced static assets, including any preloads in the generated HTML. It excludes HTML, inline scripts, images, later dynamic imports and network overhead. It is a build regression signal and does not measure real browser transfer size or interaction latency. Revisit budgets with representative device measurements.

## Local browser diagnostics

The connection page offers an opt-in measurement of the current document. It reports navigation timing, first contentful paint, the latest observed largest contentful paint and the largest observed layout-shift session window when supported. Navigation timings refer to the initial document load even after in-app navigation. Rendering observations are provisional and buffered entries may be incomplete. No metrics are uploaded or persisted. Open the connection page directly when measuring its initial load.

The Web typecheck, production build and static asset budgets passed. Browser observations and representative device benchmarks remain unverified.
