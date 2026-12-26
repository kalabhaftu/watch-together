'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AdminFeatureFlag, AdminFeatureKey } from '../../../../../../packages/contracts/admin-feature-flags';
import { AdminFeatureFlagsError, loadAdminFeatureFlags, updateAdminFeatureFlag } from './admin-feature-flags-client';

type Status = 'loading' | 'ready' | 'signed-out' | 'denied' | 'unavailable';

export function useAdminFeatureFlags() {
  const [status, setStatus] = useState<Status>('loading');
  const [items, setItems] = useState<AdminFeatureFlag[]>([]);
  const [updating, setUpdating] = useState<AdminFeatureKey | null>(null);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [message, setMessage] = useState('');
  const active = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setStatus('loading');
    setItems([]);
    setMessage('');
    try {
      const list = await loadAdminFeatureFlags(controller.signal);
      if (controller.signal.aborted) return;
      setItems(list.items);
      setNeedsRefresh(false);
      setStatus('ready');
    } catch (cause) {
      if (controller.signal.aborted) return;
      const code = cause instanceof AdminFeatureFlagsError ? cause.status : 503;
      setStatus(code === 401 ? 'signed-out' : code === 403 ? 'denied' : 'unavailable');
    } finally {
      if (active.current === controller) active.current = null;
    }
  }, []);

  useEffect(() => {
    void refresh();
    return () => { active.current?.abort(); active.current = null; };
  }, [refresh]);

  async function change(flag: AdminFeatureFlag, reason: string) {
    if (active.current || needsRefresh || status !== 'ready' ||
      !items.some((item) => item.key === flag.key && item.revision === flag.revision)) return;
    const controller = new AbortController();
    active.current = controller;
    setUpdating(flag.key);
    setMessage('');
    try {
      const updated = await updateAdminFeatureFlag(flag, {
        enabled: !flag.enabled, expectedRevision: flag.revision, reason,
      }, controller.signal);
      if (controller.signal.aborted) return;
      setItems((previous) => previous.map((item) => item.key === updated.key ? updated : item));
      setMessage('Feature flag updated.');
    } catch (cause) {
      if (controller.signal.aborted) return;
      const code = cause instanceof AdminFeatureFlagsError ? cause.status : 503;
      if (code === 401 || code === 403) {
        setItems([]);
        setStatus(code === 401 ? 'signed-out' : 'denied');
      } else {
        setNeedsRefresh(true);
        setMessage(code === 409 ? 'The flag changed elsewhere. Refresh before retrying.'
          : 'The update could not be confirmed. Refresh before retrying.');
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        if (!controller.signal.aborted) setUpdating(null);
      }
    }
  }
  return { status, items, updating, needsRefresh, message, refresh, change };
}
