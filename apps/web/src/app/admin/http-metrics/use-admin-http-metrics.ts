'use client';

import { useEffect, useState } from 'react';
import type { AdminHttpMetrics } from '../../../../../../packages/contracts/admin-http-metrics';
import { AdminHttpMetricsError, loadAdminHttpMetrics, type HttpMetricsScope } from './admin-http-metrics-client';

type State = { kind: 'loading' } | { kind: 'ready'; metrics: AdminHttpMetrics } |
  { kind: 'signed-out' | 'denied' | 'unavailable' };

export function useAdminHttpMetrics(scope: HttpMetricsScope) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ scope: HttpMetricsScope; revision: number; state: State } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15_000);
    let mounted = true;
    void loadAdminHttpMetrics(scope, controller.signal).then((metrics) => {
      if (mounted) setResult({ scope, revision, state: { kind: 'ready', metrics } });
    }).catch((error: unknown) => {
      if (!mounted) return;
      const status = error instanceof AdminHttpMetricsError ? error.status : 503;
      setResult({ scope, revision, state: { kind: status === 401 ? 'signed-out' : status === 403 ? 'denied' : 'unavailable' } });
    }).finally(() => window.clearTimeout(timeout));
    return () => { mounted = false; window.clearTimeout(timeout); controller.abort(); };
  }, [scope, revision]);
  const state: State = result?.scope === scope && result.revision === revision ? result.state : { kind: 'loading' };
  return { state, refresh: () => setRevision((value) => value + 1) };
}
