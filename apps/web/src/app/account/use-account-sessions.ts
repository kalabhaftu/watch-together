'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AccountSessionSummary } from '../../../../../packages/contracts/account-sessions';
import { AuthRequestError } from '../auth-client';
import { listAccountSessions, revokeAccountSession, revokeOtherAccountSessions } from './account-sessions-client';

export function useAccountSessions(onSessionExpired: () => void) {
  const [sessions, setSessions] = useState<AccountSessionSummary[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const mounted = useRef(false);
  const version = useRef(0);
  const busyActionRef = useRef<string | null>(null);
  const onSessionExpiredRef = useRef(onSessionExpired);
  onSessionExpiredRef.current = onSessionExpired;

  const load = useCallback(async () => {
    const requestVersion = ++version.current;
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const response = await listAccountSessions();
      if (!mounted.current || requestVersion !== version.current) return;
      setSessions(response.sessions);
      setHasMore(response.hasMore);
    } catch (cause) {
      if (!mounted.current || requestVersion !== version.current) return;
      if (cause instanceof AuthRequestError && cause.status === 401) {
        onSessionExpiredRef.current();
        return;
      }
      setError(cause instanceof AuthRequestError ? cause.message : 'Could not load your sign-in sessions. Try again.');
    } finally {
      if (mounted.current && requestVersion === version.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
      version.current += 1;
    };
  }, [load]);

  const revokeSession = useCallback(async (session: AccountSessionSummary) => {
    if (session.isCurrent || busyActionRef.current !== null) return;
    busyActionRef.current = session.id;
    setBusyAction(session.id);
    setError('');
    setNotice('');
    version.current += 1;
    try {
      await revokeAccountSession(session.id);
      if (!mounted.current) return;
      setSessions((current) => current.filter((item) => item.id !== session.id));
      setNotice('That session has been revoked.');
    } catch (cause) {
      if (!mounted.current) return;
      if (cause instanceof AuthRequestError && cause.status === 401) {
        onSessionExpiredRef.current();
        return;
      }
      setError(cause instanceof AuthRequestError ? cause.message : 'Could not revoke that session. Try again.');
    } finally {
      busyActionRef.current = null;
      if (mounted.current) setBusyAction(null);
    }
  }, []);

  const revokeOthers = useCallback(async () => {
    if (busyActionRef.current !== null) return;
    busyActionRef.current = 'others';
    setBusyAction('others');
    setError('');
    setNotice('');
    version.current += 1;
    try {
      await revokeOtherAccountSessions();
      if (!mounted.current) return;
      setSessions((current) => current.filter((item) => item.isCurrent));
      setHasMore(false);
      setNotice('All other active sessions have been revoked. This session is still signed in.');
    } catch (cause) {
      if (!mounted.current) return;
      if (cause instanceof AuthRequestError && cause.status === 401) {
        onSessionExpiredRef.current();
        return;
      }
      setError(cause instanceof AuthRequestError ? cause.message : 'Could not revoke other sessions. Try again.');
    } finally {
      busyActionRef.current = null;
      if (mounted.current) setBusyAction(null);
    }
  }, []);

  return { sessions, hasMore, loading, busyAction, error, notice, load, revokeSession, revokeOthers };
}
