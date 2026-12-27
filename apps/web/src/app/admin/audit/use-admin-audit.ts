'use client';

import { useEffect, useRef, useState } from 'react';
import type { AdminAuditEntry } from '../../../../../../packages/contracts/admin-audit';
import { AdminAuditError, loadAdminAudit } from './admin-audit-client';

type Status = 'loading' | 'ready' | 'signed-out' | 'denied' | 'unavailable';

export function useAdminAudit() {
  const [status, setStatus] = useState<Status>('loading');
  const [items, setItems] = useState<AdminAuditEntry[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const active = useRef<AbortController | null>(null);

  async function load(next: string | null) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError('');
    if (!next) { setStatus('loading'); setItems([]); setCursor(null); }
    try {
      const page = await loadAdminAudit(next, controller.signal);
      if (controller.signal.aborted) return;
      setItems(previous => next ? [...previous, ...page.items] : page.items);
      setCursor(page.nextCursor);
      setStatus('ready');
    } catch (cause) {
      if (controller.signal.aborted) return;
      const status = cause instanceof AdminAuditError ? cause.status : 503;
      if (status === 401 || status === 403) {
        setItems([]); setCursor(null); setStatus(status === 401 ? 'signed-out' : 'denied');
      } else if (next) setError('More audit entries could not be loaded. Try again.');
      else setStatus('unavailable');
    } finally {
      if (active.current === controller) { active.current = null; setBusy(false); }
    }
  }

  useEffect(() => {
    void load(null);
    return () => { active.current?.abort(); active.current = null; };
  }, []);

  return { status, items, cursor, busy, error, refresh: () => void load(null), more: () => cursor && void load(cursor) };
}
