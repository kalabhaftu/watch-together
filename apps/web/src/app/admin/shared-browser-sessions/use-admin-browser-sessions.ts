'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AdminBrowserSession } from '../../../../../../packages/contracts/admin-shared-browser';
import {
  AdminBrowserRequestError, loadAdminBrowserSessions, terminateAdminBrowserSession,
} from './admin-browser-sessions-client';

type ViewStatus = 'loading' | 'ready' | 'signed-out' | 'denied' | 'unavailable';

export function useAdminBrowserSessions() {
  const [status, setStatus] = useState<ViewStatus>('loading');
  const [items, setItems] = useState<AdminBrowserSession[]>([]);
  const [terminating, setTerminating] = useState<string | null>(null);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const active = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setStatus('loading');
    setError('');
    setNotice('');
    try {
      const list = await loadAdminBrowserSessions(controller.signal);
      if (controller.signal.aborted) return;
      setItems(list.items);
      setNeedsRefresh(false);
      setStatus('ready');
    } catch (cause) {
      if (controller.signal.aborted) return;
      setItems([]);
      setStatus(cause instanceof AdminBrowserRequestError && cause.status === 401 ? 'signed-out'
        : cause instanceof AdminBrowserRequestError && cause.status === 403 ? 'denied' : 'unavailable');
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

  async function terminate(sessionId: string, reason: string): Promise<boolean> {
    if (active.current || needsRefresh || status !== 'ready' || !items.some((item) => item.sessionId === sessionId)) {
      return false;
    }
    const controller = new AbortController();
    active.current = controller;
    setTerminating(sessionId);
    setError('');
    setNotice('');
    try {
      await terminateAdminBrowserSession(sessionId, reason, controller.signal);
      if (controller.signal.aborted) return false;
      setItems((previous) => previous.filter((item) => item.sessionId !== sessionId));
      setNotice('The shared-browser session ended.');
      return true;
    } catch (cause) {
      if (controller.signal.aborted) return false;
      if (cause instanceof AdminBrowserRequestError && (cause.status === 401 || cause.status === 403)) {
        setItems([]);
        setStatus(cause.status === 401 ? 'signed-out' : 'denied');
      } else {
        setNeedsRefresh(true);
        setError('Termination could not be confirmed. Refresh to check the session before retrying.');
      }
      return false;
    } finally {
      if (active.current === controller) {
        active.current = null;
        if (!controller.signal.aborted) setTerminating(null);
      }
    }
  }

  return { status, items, terminating, needsRefresh, error, notice, refresh, terminate };
}
