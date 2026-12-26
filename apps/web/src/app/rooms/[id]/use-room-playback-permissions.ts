'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomPlaybackPermissions } from '../../../../../../packages/contracts/room-playback-permissions';
import { getRoomPlaybackPermissions, onRoomPlaybackPermissionsChanged } from './room-playback-permissions-client';

type PermissionState = { roomId: string; role: string; value: RoomPlaybackPermissions };

export function useRoomPlaybackPermissions(roomId: string, role: string) {
  const [state, setState] = useState<PermissionState | null>(null);
  const requestSequence = useRef(0);

  const refreshPermissions = useCallback(async () => {
    const sequence = ++requestSequence.current;
    try {
      const value = await getRoomPlaybackPermissions(roomId);
      if (sequence === requestSequence.current) setState({ roomId, role, value });
    } catch {
      if (sequence === requestSequence.current) setState(null);
    }
  }, [roomId, role]);

  useEffect(() => {
    void refreshPermissions();
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void refreshPermissions();
    };
    const unsubscribe = onRoomPlaybackPermissionsChanged(roomId, () => void refreshPermissions());
    const timer = window.setInterval(refreshWhenVisible, 10_000);
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      ++requestSequence.current;
      unsubscribe();
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [refreshPermissions, roomId]);

  const permissions = state?.roomId === roomId && state.role === role ? state.value : null;
  return { canControlPlayback: role === 'owner' || permissions?.canControl === true, refreshPermissions };
}
