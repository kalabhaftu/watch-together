import { Injectable } from '@nestjs/common';

const WINDOW_SECONDS = 300;
const SERIES_BUCKET_SECONDS = 60;
const MAX_ROUTES = 256;
const MAX_RETURNED_ROUTES = 20;
const LATENCY_BOUNDS = [25, 100, 250, 500, 1_000, 2_500, 5_000] as const;
const METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']);

type RouteCounts = { requests: number; serverErrors: number; durationMs: number };
type WindowBucket = RouteCounts & {
  second: number;
  clientErrors: number;
  latency: number[];
  routes: Map<string, RouteCounts>;
};

function emptyCounts(): RouteCounts { return { requests: 0, serverErrors: 0, durationMs: 0 }; }

function addCounts(target: RouteCounts, source: RouteCounts): void {
  target.requests += source.requests;
  target.serverErrors += source.serverErrors;
  target.durationMs += source.durationMs;
}

function routeKey(method: string, template: string | undefined): string {
  // Templates come from the router, never the request URL or its query string.
  const route = template && template.length <= 160 && /^\/[A-Za-z0-9_/:.*-]*$/u.test(template)
    ? template : '<unmatched>';
  return `${METHODS.has(method) ? method : 'OTHER'} ${route}`;
}

@Injectable()
export class HttpMetricsService {
  private readonly started = new WeakMap<object, bigint>();
  private readonly buckets: WindowBucket[] = [];

  begin(request: object): void { this.started.set(request, process.hrtime.bigint()); }

  finish(request: object, method: string, template: string | undefined, status: number): void {
    const start = this.started.get(request);
    if (start === undefined) return;
    this.started.delete(request);
    const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
    const second = Math.floor(Date.now() / 1_000);
    const slot = second % WINDOW_SECONDS;
    let bucket = this.buckets[slot];
    if (!bucket || bucket.second !== second) {
      bucket = { ...emptyCounts(), second, clientErrors: 0, latency: Array<number>(LATENCY_BOUNDS.length + 1).fill(0), routes: new Map() };
      this.buckets[slot] = bucket;
    }
    const counts = { requests: 1, serverErrors: status >= 500 ? 1 : 0, durationMs };
    addCounts(bucket, counts);
    if (status >= 400 && status < 500) bucket.clientErrors++;
    const index = LATENCY_BOUNDS.findIndex((bound) => durationMs <= bound);
    bucket.latency[index < 0 ? LATENCY_BOUNDS.length : index]!++;
    let key = routeKey(method, template);
    if (!bucket.routes.has(key) && bucket.routes.size >= MAX_ROUTES) key = 'OTHER <overflow>';
    const route = bucket.routes.get(key) ?? emptyCounts();
    addCounts(route, counts);
    bucket.routes.set(key, route);
  }

  snapshot() {
    const now = Math.floor(Date.now() / 1_000);
    const totals = emptyCounts();
    const latency = Array<number>(LATENCY_BOUNDS.length + 1).fill(0);
    const routes = new Map<string, RouteCounts>();
    const seriesStart = now - WINDOW_SECONDS + 1;
    const series = Array.from({ length: WINDOW_SECONDS / SERIES_BUCKET_SECONDS }, (_, index) => ({
      start: seriesStart + index * SERIES_BUCKET_SECONDS,
      ...emptyCounts(),
      clientErrors: 0,
    }));
    let clientErrors = 0;
    for (const bucket of this.buckets) {
      if (!bucket || bucket.second <= now - WINDOW_SECONDS || bucket.second > now) continue;
      addCounts(totals, bucket);
      clientErrors += bucket.clientErrors;
      const interval = series[Math.floor((bucket.second - seriesStart) / SERIES_BUCKET_SECONDS)];
      if (interval) {
        addCounts(interval, bucket);
        interval.clientErrors += bucket.clientErrors;
      }
      bucket.latency.forEach((count, index) => { latency[index]! += count; });
      for (const [key, counts] of bucket.routes) {
        const route = routes.get(key) ?? emptyCounts();
        addCounts(route, counts);
        routes.set(key, route);
      }
    }
    let cumulative = 0;
    let p95UpperBoundMs: number | null = null;
    for (let i = 0; i < LATENCY_BOUNDS.length; i++) {
      cumulative += latency[i]!;
      if (totals.requests > 0 && cumulative >= Math.ceil(totals.requests * 0.95)) {
        p95UpperBoundMs = LATENCY_BOUNDS[i]!;
        break;
      }
    }
    const summarize = (counts: RouteCounts) => ({
      requests: counts.requests, serverErrors: counts.serverErrors,
      meanMs: counts.requests ? Math.round(counts.durationMs / counts.requests * 10) / 10 : null,
    });
    return {
      scope: 'instance' as const, windowSeconds: WINDOW_SECONDS, checkedAt: new Date().toISOString(),
      ...summarize(totals), clientErrors, p95UpperBoundMs,
      series: series.map(({ start, clientErrors: errors, ...counts }) => ({
        startAt: new Date(start * 1_000).toISOString(),
        endAt: new Date((start + SERIES_BUCKET_SECONDS) * 1_000).toISOString(),
        ...summarize(counts), clientErrors: errors,
      })),
      routes: [...routes].sort((a, b) => b[1].requests - a[1].requests || a[0].localeCompare(b[0]))
        .slice(0, MAX_RETURNED_ROUTES).map(([route, counts]) => ({ route, ...summarize(counts) })),
    };
  }
}
