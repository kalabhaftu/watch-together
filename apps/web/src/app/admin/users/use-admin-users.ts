'use client';

import { useEffect, useRef, useState } from 'react';
import { readAdminUserSearch, type AdminUser } from '../../../../../../packages/contracts/admin-users';
import { AdminUsersError, revokeAdminUserSessions, searchAdminUsers } from './admin-users-client';

type Status = 'idle' | 'loading' | 'ready' | 'signed-out' | 'denied' | 'unavailable';

export function useAdminUsers() {
  const [status, setStatus] = useState<Status>('idle');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<AdminUser[]>([]);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [message, setMessage] = useState('');
  const active = useRef<AbortController | null>(null);

  useEffect(() => () => { active.current?.abort(); active.current = null; }, []);

  async function search(prefix: string) {
    if (active.current || !readAdminUserSearch(prefix)) return;
    const controller = new AbortController();
    active.current = controller;
    setQuery(prefix);
    setStatus('loading');
    setItems([]);
    setMessage('');
    try {
      const list = await searchAdminUsers(prefix, controller.signal);
      if (controller.signal.aborted) return;
      setItems(list.items);
      setNeedsRefresh(false);
      setStatus('ready');
    } catch (cause) {
      if (controller.signal.aborted) return;
      const code = cause instanceof AdminUsersError ? cause.status : 503;
      setStatus(code === 401 ? 'signed-out' : code === 403 ? 'denied' : 'unavailable');
    } finally {
      if (active.current === controller) active.current = null;
    }
  }

  async function revoke(userId: string, reason: string) {
    if (active.current || needsRefresh || status !== 'ready' || !items.some((item) => item.userId === userId)) return;
    const controller = new AbortController();
    active.current = controller;
    setRevoking(userId);
    setMessage('');
    try {
      const result = await revokeAdminUserSessions(userId, reason, controller.signal);
      if (controller.signal.aborted) return;
      setMessage(`Revoked ${result.revokedSessions.toLocaleString()} Watch sign-in sessions. Refresh to see current counts.`);
      setNeedsRefresh(true);
    } catch (cause) {
      if (controller.signal.aborted) return;
      const code = cause instanceof AdminUsersError ? cause.status : 503;
      if (code === 401 || code === 403) {
        setItems([]);
        setStatus(code === 401 ? 'signed-out' : 'denied');
      } else {
        setNeedsRefresh(true);
        setMessage('Revocation could not be confirmed. Refresh before retrying.');
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        if (!controller.signal.aborted) setRevoking(null);
      }
    }
  }

  return { status, query, items, revoking, needsRefresh, message, search, revoke };
}
