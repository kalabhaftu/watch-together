import { readAdminHttpMetrics } from '../../../../../../packages/contracts/admin-http-metrics';

export type HttpMetricsScope = 'instance' | 'cluster';

export class AdminHttpMetricsError extends Error {
  constructor(public readonly status: number) {
    super('HTTP metrics could not be loaded.');
  }
}

export async function loadAdminHttpMetrics(scope: HttpMetricsScope, signal: AbortSignal) {
  try {
    const response = await fetch(`/api/admin/http-metrics?scope=${scope}`, {
      credentials: 'same-origin', cache: 'no-store', signal,
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new AdminHttpMetricsError(response.status);
    }
    const metrics = readAdminHttpMetrics(await response.json() as unknown, scope);
    if (!metrics) throw new AdminHttpMetricsError(502);
    return metrics;
  } catch (error) {
    if (signal.aborted || error instanceof AdminHttpMetricsError) throw error;
    throw new AdminHttpMetricsError(503);
  }
}
