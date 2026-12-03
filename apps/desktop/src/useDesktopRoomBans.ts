import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomBanSummary } from '../../../packages/contracts/room-bans';
import { banDesktopRoomMember, loadDesktopRoomBans, unbanDesktopRoomMember } from './desktop-room-bans-client';

function readableError(error: unknown, fallback: string): string {
  if (typeof error === 'string' && error.trim()) return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return fallback;
}

export function useDesktopRoomBans(roomId: string, enabled: boolean) {
  const [bans, setBans] = useState<RoomBanSummary[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<'unban' | 'disconnect' | null>(null);
  const operationSequence = useRef(0);
  const activeOperation = useRef<number | null>(null);
  const nextCursorRef = useRef<string | null>(null);
  const currentRoom = useRef({ roomId, enabled });
  currentRoom.current = { roomId, enabled };

  const refresh = useCallback(async () => {
    if (!enabled || activeOperation.current !== null) return;
    const operation = ++operationSequence.current;
    activeOperation.current = operation;
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const page = await loadDesktopRoomBans(roomId);
      if (activeOperation.current === operation && currentRoom.current.roomId === roomId && currentRoom.current.enabled) {
        setBans(page.bans);
        nextCursorRef.current = page.nextCursor;
        setNextCursor(page.nextCursor);
      }
    } catch (cause) {
      if (activeOperation.current === operation && currentRoom.current.roomId === roomId && currentRoom.current.enabled) {
        setError(readableError(cause, 'Could not load room bans. Try again.'));
      }
    } finally {
      if (activeOperation.current === operation) {
        activeOperation.current = null;
        setLoading(false);
      }
    }
  }, [enabled, roomId]);

  const loadMore = useCallback(async () => {
    const cursor = nextCursorRef.current;
    if (!enabled || !cursor || activeOperation.current !== null) return;
    const operation = ++operationSequence.current;
    activeOperation.current = operation;
    setLoadingMore(true);
    setError('');
    try {
      const page = await loadDesktopRoomBans(roomId, cursor);
      if (activeOperation.current === operation && currentRoom.current.roomId === roomId && currentRoom.current.enabled) {
        setBans((current) => {
          const currentIds = new Set(current.map((ban) => ban.userId.toLowerCase()));
          return [...current, ...page.bans.filter((ban) => !currentIds.has(ban.userId.toLowerCase()))];
        });
        nextCursorRef.current = page.nextCursor;
        setNextCursor(page.nextCursor);
      }
    } catch (cause) {
      if (activeOperation.current === operation && currentRoom.current.roomId === roomId && currentRoom.current.enabled) {
        setError(readableError(cause, 'Could not load more room bans. Try again.'));
      }
    } finally {
      if (activeOperation.current === operation) {
        activeOperation.current = null;
        setLoadingMore(false);
      }
    }
  }, [enabled, roomId]);

  useEffect(() => {
    activeOperation.current = null;
    operationSequence.current += 1;
    nextCursorRef.current = null;
    setBans([]);
    setLoading(false);
    setLoadingMore(false);
    setNextCursor(null);
    setError('');
    setNotice('');
    setPendingUserId(null);
    setPendingAction(null);
    if (enabled) void refresh();
    return () => {
      activeOperation.current = null;
      operationSequence.current += 1;
    };
  }, [enabled, refresh, roomId]);

  const unban = useCallback(async (ban: RoomBanSummary) => {
    if (!enabled || activeOperation.current !== null || !bans.some((entry) => entry.userId === ban.userId)) return;
    const operation = ++operationSequence.current;
    activeOperation.current = operation;
    setPendingUserId(ban.userId);
    setPendingAction('unban');
    setError('');
    setNotice('');
    try {
      await unbanDesktopRoomMember(roomId, ban.userId);
      if (activeOperation.current !== operation || currentRoom.current.roomId !== roomId || !currentRoom.current.enabled) return;
      setBans((current) => current.filter((entry) => entry.userId !== ban.userId));
      setNotice(`${ban.displayName} can join this room again.`);
    } catch (cause) {
      if (activeOperation.current === operation && currentRoom.current.roomId === roomId && currentRoom.current.enabled) {
        setError(readableError(cause, 'Could not unban this account. Try again.'));
      }
    } finally {
      if (activeOperation.current === operation) {
        activeOperation.current = null;
        setPendingUserId(null);
        setPendingAction(null);
      }
    }
  }, [bans, enabled, roomId]);

  const retryMediaDisconnect = useCallback(async (ban: RoomBanSummary) => {
    if (!enabled || activeOperation.current !== null || !bans.some((entry) => entry.userId === ban.userId)) return;
    const operation = ++operationSequence.current;
    activeOperation.current = operation;
    setPendingUserId(ban.userId);
    setPendingAction('disconnect');
    setError('');
    setNotice('');
    try {
      await banDesktopRoomMember(roomId, ban.userId);
      if (activeOperation.current === operation && currentRoom.current.roomId === roomId && currentRoom.current.enabled) {
        setNotice(`A live media disconnect was requested for ${ban.displayName}.`);
      }
    } catch (cause) {
      if (activeOperation.current === operation && currentRoom.current.roomId === roomId && currentRoom.current.enabled) {
        setError(readableError(cause, 'Could not disconnect this account from live media. Try again.'));
      }
    } finally {
      if (activeOperation.current === operation) {
        activeOperation.current = null;
        setPendingUserId(null);
        setPendingAction(null);
      }
    }
  }, [bans, enabled, roomId]);

  return { bans, loading, loadingMore, nextCursor, error, notice, pendingUserId, pendingAction, refresh, loadMore, unban, retryMediaDisconnect };
}
