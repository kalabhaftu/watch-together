export const HTTP_LATENCY_BOUNDS = [25, 100, 250, 500, 1_000, 2_500, 5_000] as const;

type RouteSummary = { requests: number; serverErrors: number; meanMs: number | null };
type MetricSummary = RouteSummary & { clientErrors: number; p95UpperBoundMs: number | null };
type MetricInterval = MetricSummary & { startAt: string; endAt: string };
type MetricsBase = MetricSummary & { windowSeconds: 300; checkedAt: string; series: MetricInterval[] };

export type AdminHttpMetrics =
  | (MetricsBase & { scope: 'instance'; routes: (RouteSummary & { route: string })[] })
  | (MetricsBase & { scope: 'cluster'; aggregation: 'best-effort'; bucketSeconds: 10; startAt: string; endAt: string });

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function timestamp(value: unknown): value is string {
  if (typeof value !== 'string' || value.length !== 24) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value;
}

function routeSummary(value: Record<string, unknown>): RouteSummary | null {
  const { requests, serverErrors, meanMs } = value;
  if (!count(requests) || !count(serverErrors) || serverErrors > requests ||
    !(meanMs === null ? requests === 0 : requests > 0 && typeof meanMs === 'number' &&
      Number.isFinite(meanMs) && meanMs >= 0 && meanMs <= 1e12)) return null;
  return { requests, serverErrors, meanMs: meanMs as number | null };
}

function summary(value: unknown): MetricSummary | null {
  if (!record(value)) return null;
  const base = routeSummary(value);
  const { clientErrors, p95UpperBoundMs } = value;
  if (!base || !count(clientErrors) || clientErrors + base.serverErrors > base.requests ||
    !(p95UpperBoundMs === null || (base.requests > 0 && typeof p95UpperBoundMs === 'number' &&
      HTTP_LATENCY_BOUNDS.some((bound) => bound === p95UpperBoundMs)))) return null;
  return { ...base, clientErrors, p95UpperBoundMs: p95UpperBoundMs as number | null };
}

export function readAdminHttpMetrics(value: unknown, scope: 'instance' | 'cluster'): AdminHttpMetrics | null {
  if (!record(value) || value.scope !== scope || value.windowSeconds !== 300 || !timestamp(value.checkedAt) ||
    !Array.isArray(value.series) || value.series.length !== 5) return null;
  const total = summary(value);
  if (!total) return null;
  const series: MetricInterval[] = [];
  for (const row of value.series) {
    if (!record(row) || !timestamp(row.startAt) || !timestamp(row.endAt)) return null;
    const counts = summary(row);
    if (!counts || Date.parse(row.endAt) - Date.parse(row.startAt) !== 60_000 ||
      (series.length && series[series.length - 1]!.endAt !== row.startAt)) return null;
    series.push({ ...counts, startAt: row.startAt, endAt: row.endAt });
  }
  if (series.reduce((sum, row) => sum + row.requests, 0) !== total.requests ||
    series.reduce((sum, row) => sum + row.clientErrors, 0) !== total.clientErrors ||
    series.reduce((sum, row) => sum + row.serverErrors, 0) !== total.serverErrors) return null;
  const base = { ...total, windowSeconds: 300 as const, checkedAt: value.checkedAt, series };
  if (scope === 'cluster') {
    if (value.aggregation !== 'best-effort' || value.bucketSeconds !== 10 || !timestamp(value.startAt) ||
      !timestamp(value.endAt) || value.startAt !== series[0]!.startAt || value.endAt !== series[4]!.endAt) return null;
    return { ...base, scope, aggregation: 'best-effort', bucketSeconds: 10, startAt: value.startAt, endAt: value.endAt };
  }
  if (!Array.isArray(value.routes) || value.routes.length > 20) return null;
  const routes: (RouteSummary & { route: string })[] = [];
  const seen = new Set<string>();
  for (const row of value.routes) {
    if (!record(row) || typeof row.route !== 'string' || row.route.length > 168 ||
      !/^(?:GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS|OTHER) (?:\/[A-Za-z0-9_/:.*-]*|<unmatched>|<overflow>)$/u.test(row.route) ||
      seen.has(row.route)) return null;
    const counts = routeSummary(row);
    if (!counts) return null;
    seen.add(row.route);
    routes.push({ ...counts, route: row.route });
  }
  return { ...base, scope, routes };
}
