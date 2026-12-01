import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActiveDesktopRoomInvite } from './desktop-room-invite-management-contract';
import { loadDesktopActiveRoomInvites, revokeDesktopRoomInvite } from './desktop-room-invite-management';

function readableError(error: unknown): string {
  if (typeof error === 'string' && error.trim()) return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The room invitation service could not complete the request. Try again.';
}

export function useDesktopRoomInviteManagement(roomId: string | null, enabled: boolean) {
  const [invites, setInvites] = useState<ActiveDesktopRoomInvite[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const operationSequence = useRef(0);
  const activeOperation = useRef<number | null>(null);
  const currentRoom = useRef({ roomId, enabled });
  currentRoom.current = { roomId, enabled };

  const refresh = useCallback(async () => {
    if (!roomId || !enabled || activeOperation.current !== null) return;
    const operation = ++operationSequence.current;
    activeOperation.current = operation;
    setRefreshing(true);
    setError('');
    setNotice('');
    try {
      const next = await loadDesktopActiveRoomInvites(roomId);
      if (
        activeOperation.current === operation && currentRoom.current.roomId === roomId && currentRoom.current.enabled
      ) setInvites(next);
    } catch (cause) {
      if (
        activeOperation.current === operation && currentRoom.current.roomId === roomId && currentRoom.current.enabled
      ) setError(readableError(cause));
    } finally {
      if (activeOperation.current === operation) {
        activeOperation.current = null;
        setRefreshing(false);
      }
    }
  }, [enabled, roomId]);

  useEffect(() => {
    activeOperation.current = null;
    operationSequence.current += 1;
    setInvites([]);
    setRefreshing(false);
    setRevokingId(null);
    setError('');
    setNotice('');
    if (!roomId || !enabled) {
      return;
    }
    void refresh();
    return () => {
      activeOperation.current = null;
      operationSequence.current += 1;
    };
  }, [enabled, refresh, roomId]);

  const revoke = useCallback(async (inviteId: string): Promise<boolean> => {
    if (!roomId || !enabled || activeOperation.current !== null || !invites.some((invite) => invite.id === inviteId)) {
      return false;
    }
    const operation = ++operationSequence.current;
    activeOperation.current = operation;
    setRevokingId(inviteId);
    setError('');
    setNotice('');
    try {
      await revokeDesktopRoomInvite(roomId, inviteId);
      if (
        activeOperation.current !== operation || currentRoom.current.roomId !== roomId || !currentRoom.current.enabled
      ) return false;
      setInvites((current) => current.filter((invite) => invite.id !== inviteId));
      setNotice('Invitation link revoked. It can no longer add members.');
      return true;
    } catch (cause) {
      if (
        activeOperation.current === operation && currentRoom.current.roomId === roomId && currentRoom.current.enabled
      ) setError(readableError(cause));
      return false;
    } finally {
      if (activeOperation.current === operation) {
        activeOperation.current = null;
        setRevokingId(null);
      }
    }
  }, [enabled, invites, roomId]);

  return { invites, refreshing, revokingId, error, notice, refresh, revoke };
}
