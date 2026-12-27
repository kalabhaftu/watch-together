import { HTTP_LATENCY_BOUNDS } from '../../../../packages/contracts/admin-http-metrics.js';

export { HTTP_LATENCY_BOUNDS };

export function httpLatencyBucket(durationMs: number): number {
  const index = HTTP_LATENCY_BOUNDS.findIndex((bound) => durationMs <= bound);
  return index < 0 ? HTTP_LATENCY_BOUNDS.length : index;
}

export function httpP95UpperBound(latency: readonly number[], requests: number): number | null {
  if (!requests) return null;
  let cumulative = 0;
  for (let index = 0; index < HTTP_LATENCY_BOUNDS.length; index++) {
    cumulative += latency[index] ?? 0;
    if (cumulative >= Math.ceil(requests * 0.95)) return HTTP_LATENCY_BOUNDS[index]!;
  }
  return null;
}
