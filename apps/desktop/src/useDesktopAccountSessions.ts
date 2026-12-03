import { useCallback, useEffect, useRef, useState } from 'react';
import type { AccountSessionSummary } from '../../../packages/contracts/account-sessions';
import {
  listDesktopAccountSessions,
  revokeDesktopAccountSession,
  revokeOtherDesktopAccountSessions,
} from './desktop-account-sessions-client';

type DesktopAccountSessionsOptions = {
  onSessionExpired(): void;
};

function apiErrorStatus(error: unknown): number | null {
  if (typeof error !== 'object' || error === null || !('status' in error)) return null;
  return typeof error.status === 'number' ? error.status : null;
}

function readableSessionError(error: unknown, fallback: string): string {
  if (typeof error === 'string' && error.length > 0) return error;
  if (error instanceof Error && error.message) return error.message;
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  ) return error.message;
  return fallback;
}

export function useDesktopAccountSessions({ onSessionExpired }: DesktopAccountSessionsOptions) {
  const [sessions, setSessions] = useState<AccountSessionSummary[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const mounted = useRef(false);
  const requestVersion = useRef(0);
  const busyActionRef = useRef<string | null>(null);
  const onSessionExpiredRef = useRef(onSessionExpired);
  onSessionExpiredRef.current = onSessionExpired;

  const load = useCallback(async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const response = await listDesktopAccountSessions();
      if (!mounted.current || requestVersion.current !== version) return;
      setSessions(response.sessions);
      setHasMore(response.hasMore);
    } catch (cause) {
      if (!mounted.current || requestVersion.current !== version) return;
      if (apiErrorStatus(cause) === 401) {
        onSessionExpiredRef.current();
        return;
      }
      setError(readableSessionError(cause, 'Could not load your sign-in sessions. Try again.'));
    } finally {
      if (mounted.current && requestVersion.current === version) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
      requestVersion.current += 1;
    };
  }, [load]);

  const revokeSession = useCallback(async (session: AccountSessionSummary) => {
    if (session.isCurrent || busyActionRef.current !== null) return;
    busyActionRef.current = session.id;
    setBusyAction(session.id);
    setError('');
    setNotice('');
    requestVersion.current += 1;
    try {
      await revokeDesktopAccountSession(session.id);
      if (!mounted.current) return;
      if (hasMore) {
        try {
          const response = await listDesktopAccountSessions();
          if (!mounted.current) return;
          setSessions(response.sessions);
          setHasMore(response.hasMore);
        } catch (cause) {
          if (!mounted.current) return;
          if (apiErrorStatus(cause) === 401) {
            onSessionExpiredRef.current();
            return;
          }
          setSessions((current) => current.filter((item) => item.id !== session.id));
          setError(readableSessionError(cause, 'The session was revoked, but the session list could not be refreshed.'));
        }
      } else {
        setSessions((current) => current.filter((item) => item.id !== session.id));
      }
      setNotice('That session has been revoked.');
    } catch (cause) {
      if (!mounted.current) return;
      if (apiErrorStatus(cause) === 401) {
        onSessionExpiredRef.current();
        return;
      }
      setError(readableSessionError(cause, 'Could not revoke that session. Try again.'));
    } finally {
      busyActionRef.current = null;
      if (mounted.current) setBusyAction(null);
    }
  }, [hasMore]);

  const revokeOthers = useCallback(async () => {
    if (busyActionRef.current !== null) return;
    busyActionRef.current = 'others';
    setBusyAction('others');
    setError('');
    setNotice('');
    requestVersion.current += 1;
    try {
      await revokeOtherDesktopAccountSessions();
      if (!mounted.current) return;
      setSessions((current) => current.filter((session) => session.isCurrent));
      setHasMore(false);
      setNotice('All other active sessions have been revoked. This desktop app is still signed in.');
    } catch (cause) {
      if (!mounted.current) return;
      if (apiErrorStatus(cause) === 401) {
        onSessionExpiredRef.current();
        return;
      }
      setError(readableSessionError(cause, 'Could not revoke other sessions. Try again.'));
    } finally {
      busyActionRef.current = null;
      if (mounted.current) setBusyAction(null);
    }
  }, []);

  return { sessions, hasMore, loading, busyAction, error, notice, load, revokeSession, revokeOthers };
}
