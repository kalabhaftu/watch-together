import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import type { SharedBrowserJoinResponse, SharedBrowserSession } from '../../../../../../packages/contracts/shared-browser';
import { joinSharedBrowserSession, SharedBrowserRequestError } from './shared-browser-client';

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
    const remaining = expiresAt - Date.now();
    let disposed = false;
    let retryTimer: number | undefined;
    let retryDelay = 1_000;
    const disconnect = () => {
      if (disposed) return;
      disposed = true;
      setCredential(null);
      setError('The shared browser connection could not be renewed. Join again to reconnect.');
    };
    if (!Number.isFinite(remaining) || remaining <= 0) {
      disconnect();
      return;
    }

    // Keep the existing connection during transient renewal failures, but never
    // retain it past expiry or across a failed control-role change.
    const expiryTimer = window.setTimeout(disconnect, Math.min(remaining, 2_147_483_647));
    const renew = async () => {
      if (disposed) return;
      if (Date.now() >= expiresAt) {
        disconnect();
        return;
      }
      try {
        const next = await joinSharedBrowserSession(roomId, sessionId);
        if (!disposed && Date.now() < expiresAt) setCredential(next);
        else if (!disposed) disconnect();
      } catch (error) {
        if (disposed) return;
        const transient = error instanceof SharedBrowserRequestError &&
          (error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500);
        const timeLeft = expiresAt - Date.now();
        if (roleChanged || !transient || timeLeft <= retryDelay) {
          disconnect();
          return;
        }
        retryTimer = window.setTimeout(() => void renew(), retryDelay);
        retryDelay = Math.min(retryDelay * 2, 5_000);
      }
    };
    // A grant capped by the session expiry cannot be extended.
    if (roleChanged || (Number.isFinite(sessionExpiresAt) && expiresAt < sessionExpiresAt)) {
      const delay = roleChanged ? 0 : Math.max(0, remaining - Math.min(30_000, Math.max(1_000, remaining * 0.1)));
      retryTimer = window.setTimeout(() => void renew(), delay);
    }
    return () => {
      disposed = true;
      window.clearTimeout(expiryTimer);
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, [roomId, sessionId, sessionExpiry, role, credential, setCredential, setError]);
}
