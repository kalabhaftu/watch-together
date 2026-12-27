# HTTP metrics time series

## Decision

The restricted administrative HTTP metrics response includes five 60-second intervals from the existing five-minute per-instance window. Each interval reports completed request counts, client and server errors and mean latency. Intervals use inclusive start and exclusive end timestamps and move with the snapshot time. Empty intervals have a null mean.

The series uses the existing bounded counters and contains no request identifiers, URLs or payloads. It resets when the process restarts and does not aggregate replicas.

## Verification

API typechecking and compilation passed. Runtime behavior and overhead remain unverified.
