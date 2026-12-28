import { useCallback, useEffect, useRef, useState } from 'react';
import type { DirectMessagePin } from '../../../packages/contracts/direct-message-pins';
import { listDesktopDirectMessagePins, setDesktopDirectMessagePin } from './desktop-direct-message-pins-client';

export function useDesktopDirectMessagePins({ accountId, conversationId, enabled }: {
  accountId: string;
  conversationId: string | null;
  enabled: boolean;
}) {
  const scope = enabled && conversationId ? `${accountId.toLowerCase()}:${conversationId.toLowerCase()}` : null;
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const revision = useRef(0);
  const pendingRef = useRef<{ scope: string } | null>(null);
  const [snapshot, setSnapshot] = useState<{ scope: string; pins: DirectMessagePin[] } | null>(null);
  const [pending, setPending] = useState<{ scope: string; id: string } | null>(null);
  const [failure, setFailure] = useState<{ scope: string; message: string } | null>(null);

  const refresh = useCallback(async () => {
    if (!scope || !conversationId || scopeRef.current !== scope || pendingRef.current?.scope === scope ||
      document.visibilityState === 'hidden' || !navigator.onLine) return;
    const request = ++revision.current;
    try {
      const pins = await listDesktopDirectMessagePins(conversationId);
      if (scopeRef.current !== scope || request !== revision.current) return;
      setSnapshot({ scope, pins });
      setFailure(null);
    } catch {
      if (scopeRef.current !== scope || request !== revision.current) return;
      setSnapshot(null);
      setFailure({ scope, message: 'Pinned messages could not be refreshed. Try again shortly.' });
    }
  }, [scope, conversationId]);

  useEffect(() => {
    revision.current++;
    pendingRef.current = null;
    setSnapshot(null);
    setPending(null);
    setFailure(null);
    if (!scope) return;
    void refresh();
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    const onOnline = () => void refresh();
    const timer = window.setInterval(onVisible, 60_000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    return () => {
      revision.current++;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
  }, [scope, refresh]);

  const setPinned = useCallback(async (messageId: string, pinned: boolean) => {
    if (!scope || !conversationId || scopeRef.current !== scope || pendingRef.current?.scope === scope) return;
    revision.current++;
    const operation = { scope };
    pendingRef.current = operation;
    setPending({ scope, id: messageId.toLowerCase() });
    setFailure(null);
    try {
      await setDesktopDirectMessagePin(conversationId, messageId, pinned);
      if (scopeRef.current !== scope || pendingRef.current !== operation) return;
      pendingRef.current = null;
      setPending(null);
      await refresh();
    } catch {
      if (scopeRef.current === scope && pendingRef.current === operation) {
        setFailure({ scope, message: 'The pin could not be changed. Refresh and try again.' });
      }
    } finally {
      if (scopeRef.current === scope && pendingRef.current === operation) {
        pendingRef.current = null;
        setPending(null);
      }
    }
  }, [scope, conversationId, refresh]);

  const pins = snapshot?.scope === scope ? snapshot.pins : [];
  return {
    pins,
    ready: snapshot !== null && snapshot.scope === scope,
    pending: pending?.scope === scope ? pending.id : null,
    error: failure?.scope === scope ? failure.message : '',
    refresh,
    setPinned,
  };
}
