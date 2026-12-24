'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomBanSummary } from '../../../../../../packages/contracts/room-bans';
import { RoomRequestError } from '../../room-request';
import { banRoomMember, getRoomBans, unbanRoomMember } from './room-bans-client';
import { useAutoDismiss } from './use-auto-dismiss';

type Feedback = { kind: 'success' | 'error'; message: string } | null;

function requestMessage(error: unknown, fallback: string): string {
  return error instanceof RoomRequestError ? error.message : fallback;
}

export function useRoomBans(roomId: string, enabled: boolean) {
  const [bans, setBans] = useState<RoomBanSummary[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  useAutoDismiss(error, () => setError(null), 10_000);
  useAutoDismiss(feedback, () => setFeedback(null), 8_000);
  const [unbanningUserId, setUnbanningUserId] = useState<string | null>(null);
  const [disconnectingUserId, setDisconnectingUserId] = useState<string | null>(null);
  const generationRef = useRef(0);
  const nextCursorRef = useRef<string | null>(null);
  const unbanningUserIdRef = useRef<string | null>(null);
  const disconnectingUserIdRef = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    const generation = generationRef.current;
    setLoading(true);
    setError(null);
    try {
      const result = await getRoomBans(roomId);
      if (generationRef.current === generation) {
        setBans(result.bans);
        nextCursorRef.current = result.nextCursor;
        setNextCursor(result.nextCursor);
      }
    } catch (loadError) {
      if (generationRef.current === generation) {
        setError(requestMessage(loadError, 'Could not load room bans. Try again.'));
      }
    } finally {
      if (generationRef.current === generation) setLoading(false);
    }
  }, [enabled, roomId]);

  const loadMore = useCallback(async () => {
    const cursor = nextCursorRef.current;
    if (!enabled || !cursor || loading || loadingMore) return;
    const generation = generationRef.current;
    setLoadingMore(true);
    setError(null);
    try {
      const result = await getRoomBans(roomId, cursor);
      if (generationRef.current === generation) {
        setBans((current) => {
          const currentIds = new Set(current.map((ban) => ban.userId));
          return [...current, ...result.bans.filter((ban) => !currentIds.has(ban.userId))];
        });
        nextCursorRef.current = result.nextCursor;
        setNextCursor(result.nextCursor);
      }
    } catch (loadError) {
      if (generationRef.current === generation) {
        setError(requestMessage(loadError, 'Could not load more room bans. Try again.'));
      }
    } finally {
      if (generationRef.current === generation) setLoadingMore(false);
    }
  }, [enabled, loading, loadingMore, roomId]);

  useEffect(() => {
    generationRef.current += 1;
    setBans([]);
    nextCursorRef.current = null;
    setNextCursor(null);
    setError(null);
    setFeedback(null);
    unbanningUserIdRef.current = null;
    disconnectingUserIdRef.current = null;
    setUnbanningUserId(null);
    setDisconnectingUserId(null);
    if (enabled) void refresh();
    return () => { generationRef.current += 1; };
  }, [enabled, refresh, roomId]);

  const unban = useCallback(async (ban: RoomBanSummary) => {
    if (!enabled || unbanningUserIdRef.current !== null || disconnectingUserIdRef.current !== null) return;
    const generation = generationRef.current;
    unbanningUserIdRef.current = ban.userId;
    setUnbanningUserId(ban.userId);
    setFeedback(null);
    try {
      await unbanRoomMember(roomId, ban.userId);
      if (generationRef.current !== generation) return;
      setBans((current) => current.filter((entry) => entry.userId !== ban.userId));
      setFeedback({ kind: 'success', message: `${ban.displayName} can join this room again.` });
    } catch (unbanError) {
      if (generationRef.current === generation) {
        setFeedback({ kind: 'error', message: requestMessage(unbanError, 'Could not unban this account. Try again.') });
      }
    } finally {
      if (generationRef.current === generation) {
        unbanningUserIdRef.current = null;
        setUnbanningUserId(null);
      }
    }
  }, [enabled, roomId]);

  const retryMediaDisconnect = useCallback(async (ban: RoomBanSummary) => {
    if (!enabled || disconnectingUserIdRef.current !== null || unbanningUserIdRef.current !== null) return;
    const generation = generationRef.current;
    disconnectingUserIdRef.current = ban.userId;
    setDisconnectingUserId(ban.userId);
    setFeedback(null);
    try {
      await banRoomMember(roomId, ban.userId);
      if (generationRef.current !== generation) return;
      setFeedback({ kind: 'success', message: `A live media disconnect was requested for ${ban.displayName}.` });
    } catch (disconnectError) {
      if (generationRef.current === generation) {
        setFeedback({ kind: 'error', message: requestMessage(disconnectError, 'Could not disconnect this account from live media. Try again.') });
      }
    } finally {
      if (generationRef.current === generation) {
        disconnectingUserIdRef.current = null;
        setDisconnectingUserId(null);
      }
    }
  }, [enabled, roomId]);

  return {
    bans,
    loading,
    loadingMore,
    nextCursor,
    error,
    feedback,
    unbanningUserId,
    disconnectingUserId,
    refresh,
    loadMore,
    unban,
    retryMediaDisconnect,
  };
}
