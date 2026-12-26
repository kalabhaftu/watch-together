'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AdminServiceHealth } from '../../../../../../packages/contracts/admin-service-health';
import { AdminServiceHealthError, loadAdminServiceHealth } from './admin-service-health-client';

type HealthState =
  | { kind: 'loading' }
  | { kind: 'ready'; health: AdminServiceHealth }
  | { kind: 'signed-out' | 'denied' | 'unavailable' };

export function useAdminServiceHealth() {
  const [state, setState] = useState<HealthState>({ kind: 'loading' });
  const active = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setState({ kind: 'loading' });
    try {
      const health = await loadAdminServiceHealth(controller.signal);
      if (!controller.signal.aborted) setState({ kind: 'ready', health });
    } catch (cause) {
      if (controller.signal.aborted) return;
      setState({ kind: cause instanceof AdminServiceHealthError && cause.status === 401 ? 'signed-out'
        : cause instanceof AdminServiceHealthError && cause.status === 403 ? 'denied' : 'unavailable' });
    } finally {
      if (active.current === controller) active.current = null;
    }
  }, []);

  useEffect(() => {
    void refresh();
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [refresh]);

  return { state, refresh };
}
