'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomChatPermissions } from '../../../../../../packages/contracts/room-chat-permissions';
import { RoomRequestError } from '../../room-request';
import { getRoomChatPermissions, onRoomChatPermissionsChanged } from './room-chat-permissions-client';

export function useRoomChatPermissions(roomId: string, role: string) {
  const [state, setState] = useState<{ roomId: string; role: string; permissions: RoomChatPermissions } | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    try {
      const permissions = await getRoomChatPermissions(roomId);
      if (request === sequence.current) {
        setUnavailable(false);
        setState({ roomId, role, permissions });
      }
    } catch (error) {
      if (request !== sequence.current) return;
      setUnavailable(true);
      if (error instanceof RoomRequestError && [401, 403, 404].includes(error.status)) setState(null);
    }
  }, [roomId, role]);

  const onPermissionDenied = useCallback(() => {
    ++sequence.current;
    setState(null);
    void refresh();
  }, [refresh]);

  useEffect(() => {
    void refresh();
    const whenVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    const unsubscribe = onRoomChatPermissionsChanged(roomId, () => void refresh());
    const timer = window.setInterval(whenVisible, 15_000);
    document.addEventListener('visibilitychange', whenVisible);
    window.addEventListener('focus', whenVisible);
    return () => {
      ++sequence.current;
      unsubscribe();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', whenVisible);
      window.removeEventListener('focus', whenVisible);
    };
  }, [refresh, roomId]);

  return {
    permissions: state?.roomId === roomId && state.role === role ? state.permissions : null,
    unavailable,
    refresh,
    onPermissionDenied,
  };
}
