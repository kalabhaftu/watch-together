'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AdminStorageLimit, AdminStorageLimitUpdate } from '../../../../../../packages/contracts/admin-storage-limit';
import { AdminStorageLimitError, loadAdminStorageLimit, updateAdminStorageLimit } from './admin-storage-limit-client';

type StorageLimitState =
  | { kind: 'loading' }
  | { kind: 'signed-out' | 'denied' | 'unavailable' }
  | { kind: 'ready'; limit: AdminStorageLimit; saving: boolean; needsRefresh: boolean; message?: string };

export function useAdminStorageLimit() {
  const [state, setState] = useState<StorageLimitState>({ kind: 'loading' });
  const active = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setState({ kind: 'loading' });
    try {
      const limit = await loadAdminStorageLimit(controller.signal);
      if (!controller.signal.aborted) setState({ kind: 'ready', limit, saving: false, needsRefresh: false });
    } catch (cause) {
      if (controller.signal.aborted) return;
      const status = cause instanceof AdminStorageLimitError ? cause.status : 503;
      setState({ kind: status === 401 ? 'signed-out' : status === 403 ? 'denied' : 'unavailable' });
    } finally {
      if (active.current === controller) active.current = null;
    }
  }, []);

  const save = useCallback(async (update: AdminStorageLimitUpdate) => {
    if (active.current || state.kind !== 'ready' || state.needsRefresh) return;
    const controller = new AbortController();
    active.current = controller;
    const previous = state.limit;
    setState({ kind: 'ready', limit: previous, saving: true, needsRefresh: false });
    try {
      const limit = await updateAdminStorageLimit(update, controller.signal);
      if (!controller.signal.aborted) {
        setState({ kind: 'ready', limit, saving: false, needsRefresh: false, message: 'Storage limit updated.' });
      }
    } catch (cause) {
      if (controller.signal.aborted) return;
      const status = cause instanceof AdminStorageLimitError ? cause.status : 503;
      if (status === 401 || status === 403) {
        setState({ kind: status === 401 ? 'signed-out' : 'denied' });
      } else {
        setState({
          kind: 'ready', limit: previous, saving: false, needsRefresh: true,
          message: status === 409
            ? 'The limit changed elsewhere. Reload before trying again.'
            : 'The update could not be confirmed. Reload to check the current limit before retrying.',
        });
      }
    } finally {
      if (active.current === controller) active.current = null;
    }
  }, [state]);

  useEffect(() => {
    void refresh();
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [refresh]);

  return { state, refresh, save };
}
