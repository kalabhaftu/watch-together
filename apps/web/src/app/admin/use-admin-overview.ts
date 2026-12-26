import { useCallback, useEffect, useState } from 'react';
import { useViewer } from '../viewer';
import { loadAdminOverview, type AdminOverviewResult } from './admin-overview-client';

export function useAdminOverview() {
  const viewer = useViewer();
  const viewerId = viewer?.id ?? null;
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ viewerId: string; value: AdminOverviewResult } | null>(null);
  const refresh = useCallback(() => {
    setResult(null);
    setRevision((value) => value + 1);
  }, []);

  useEffect(() => {
    if (!viewerId) { setResult(null); return; }
    const controller = new AbortController();
    let active = true;
    setResult(null);
    const timeout = window.setTimeout(() => controller.abort(), 12_000);
    void loadAdminOverview(controller.signal).then((value) => {
      if (active) setResult({ viewerId, value });
    }).finally(() => window.clearTimeout(timeout));
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [viewerId, revision]);

  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  return {
    viewerLoading: viewer === undefined,
    signedOut: viewer === null,
    result: result?.viewerId === viewerId ? result.value : null,
    refresh,
  };
}
