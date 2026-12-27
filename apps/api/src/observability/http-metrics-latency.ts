export const HTTP_LATENCY_BOUNDS = [25, 100, 250, 500, 1_000, 2_500, 5_000] as const;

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
