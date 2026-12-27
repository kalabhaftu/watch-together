import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import type { SharedBrowserJoinResponse, SharedBrowserSession } from '../../../../../../packages/contracts/shared-browser';
import { joinSharedBrowserSession } from './shared-browser-client';

type Options = {
  roomId: string;
  session: SharedBrowserSession | null;
  userId: string | null;
  credential: SharedBrowserJoinResponse | null;
  setCredential: Dispatch<SetStateAction<SharedBrowserJoinResponse | null>>;
  setError: Dispatch<SetStateAction<string>>;
};

/** Rejoin with a fresh Neko profile after a control change or before a grant expires. */
export function useSharedBrowserCredentialRenewal({
  roomId, session, userId, credential, setCredential, setError,
}: Options) {
  const role = userId && session
    ? session.controllerUserId?.toLowerCase() === userId.toLowerCase() ? 'controller' : 'viewer'
    : null;
  const sessionId = session?.status === 'running' ? session.id : null;
  const sessionExpiry = session?.expiresAt;
  const previous = useRef<{ credential: SharedBrowserJoinResponse | null; role: typeof role }>({
    credential: null, role: null,
  });

  useEffect(() => {
    if (!credential || !sessionId) {
      previous.current = { credential, role };
      return;
    }

    const last = previous.current;
    const roleChanged = last.credential === credential && last.role !== null && role !== null && last.role !== role;
    if (last.credential !== credential || last.role === null) previous.current = { credential, role };

    const expiresAt = Date.parse(credential.expiresAt);
    const sessionExpiresAt = Date.parse(sessionExpiry ?? '');
    // A grant capped by the session expiry cannot be extended.
    if (!roleChanged && (!Number.isFinite(expiresAt) || expiresAt >= sessionExpiresAt)) return;
    const remaining = expiresAt - Date.now();
    const delay = roleChanged ? 0 : Math.max(0, remaining - Math.min(30_000, Math.max(1_000, remaining * 0.1)));
    let disposed = false;
    const timer = window.setTimeout(() => {
      void joinSharedBrowserSession(roomId, sessionId).then((next) => {
        if (!disposed) setCredential(next);
      }).catch(() => {
        if (!disposed) {
          setCredential(null);
          setError('The shared browser connection could not be renewed. Join again to reconnect.');
        }
      });
    }, delay);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
    };
  }, [roomId, sessionId, sessionExpiry, role, credential, setCredential, setError]);
}
