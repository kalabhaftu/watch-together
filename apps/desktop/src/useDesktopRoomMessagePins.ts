import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_ROOM_MESSAGE_PINS, type RoomMessagePin } from '../../../packages/contracts/room-message-pins';
import { listDesktopRoomMessagePins, setDesktopRoomMessagePin } from './desktop-room-message-pins-client';
import { readableRoomMessageError } from './desktop-room-message-utils';

const RECOVERY_INTERVAL_MS = 45_000;

function errorStatus(error: unknown): number | null {
  if (typeof error !== 'object' || error === null || !('status' in error)) return null;
  const status = error.status;
  return typeof status === 'number' && Number.isInteger(status) ? status : null;
}

function pinError(error: unknown, action: 'load' | 'pin' | 'unpin'): string {
  const status = errorStatus(error);
  if (status === 401) return 'Your sign-in expired. Sign in again to view pinned messages.';
  if (status === 403) return 'Only the current room owner can manage pinned messages.';
  if (status === 404) return 'The room or message is no longer available.';
  if (status === 409 && action === 'pin') return `This room already has ${MAX_ROOM_MESSAGE_PINS} pinned messages; remove one first.`;
  if (status === 429) return 'Too many pin changes. Try again shortly.';
  if (action === 'load') return 'Pinned messages could not be loaded. Try again.';
  return `The message could not be ${action === 'pin' ? 'pinned' : 'unpinned'}. ${readableRoomMessageError(error)}`;
}

export function useDesktopRoomMessagePins({
  roomId,
  accountId,
  enabled,
  isOwner,
}: {
  roomId: string;
  accountId: string;
  enabled: boolean;
  isOwner: boolean;
}) {
  const scope = `${accountId.toLowerCase()}:${roomId.toLowerCase()}`;
  const [storedScope, setStoredScope] = useState(scope);
  const [storedPins, setStoredPins] = useState<RoomMessagePin[]>([]);
  const [loading, setLoading] = useState(false);
  const [pendingMessageId, setPendingMessageId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const requestSequence = useRef(0);
  const mutationSequence = useRef(0);
  const mutationPending = useRef(false);
  const roomIdRef = useRef(roomId);
  const accountIdRef = useRef(accountId);
  const enabledRef = useRef(enabled);
  roomIdRef.current = roomId;
  accountIdRef.current = accountId;
  enabledRef.current = enabled;

  const refresh = useCallback(async () => {
    if (!enabled) return;
    const sequence = ++requestSequence.current;
    const expectedRoomId = roomId;
    const expectedAccountId = accountId;
    setLoading(true);
    setError('');
    try {
      const pins = await listDesktopRoomMessagePins(expectedRoomId);
      if (requestSequence.current === sequence && roomIdRef.current === expectedRoomId &&
        accountIdRef.current === expectedAccountId && enabledRef.current) {
        setStoredScope(scope);
        setStoredPins(pins);
      }
    } catch (cause) {
      if (requestSequence.current === sequence && roomIdRef.current === expectedRoomId &&
        accountIdRef.current === expectedAccountId && enabledRef.current) {
        if (errorStatus(cause) === 401 || errorStatus(cause) === 404) setStoredPins([]);
        setError(pinError(cause, 'load'));
      }
    } finally {
      if (requestSequence.current === sequence) setLoading(false);
    }
  }, [accountId, enabled, roomId, scope]);

  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    requestSequence.current += 1;
    mutationSequence.current += 1;
    mutationPending.current = false;
    setStoredScope(scope);
    setStoredPins([]);
    setPendingMessageId(null);
    setError('');
    setLoading(false);
    if (!enabled) return;
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshRef.current();
    }, RECOVERY_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void refreshRef.current();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      requestSequence.current += 1;
      mutationSequence.current += 1;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled, refresh, scope]);

  const setPinned = useCallback(async (messageId: string, pinned: boolean) => {
    if (!enabled || !isOwner || mutationPending.current) return;
    const sequence = ++mutationSequence.current;
    const expectedRoomId = roomId;
    const expectedAccountId = accountId;
    const isCurrent = () => mutationSequence.current === sequence && roomIdRef.current === expectedRoomId &&
      accountIdRef.current === expectedAccountId && enabledRef.current;
    mutationPending.current = true;
    setPendingMessageId(messageId);
    setError('');
    try {
      await setDesktopRoomMessagePin(expectedRoomId, messageId, pinned);
      if (isCurrent()) await refresh();
    } catch (cause) {
      if (isCurrent()) setError(pinError(cause, pinned ? 'pin' : 'unpin'));
    } finally {
      if (isCurrent()) {
        mutationPending.current = false;
        setPendingMessageId(null);
      }
    }
  }, [accountId, enabled, isOwner, refresh, roomId]);

  return {
    enabled,
    pins: enabled && storedScope === scope ? storedPins : [],
    loading: enabled && storedScope === scope && loading,
    pendingMessageId: storedScope === scope ? pendingMessageId : null,
    error: storedScope === scope ? error : '',
    refresh,
    setPinned,
    maxPins: MAX_ROOM_MESSAGE_PINS,
  };
}
