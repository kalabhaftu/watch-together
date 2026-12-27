import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomTitleColor } from '../../../packages/contracts/room-title-color';
import { getDesktopRoomTitleColor, updateDesktopRoomTitleColor } from './desktop-room-title-color-client';

export function useDesktopRoomTitleColor(roomId: string) {
  const [snapshot, setSnapshot] = useState<RoomTitleColor | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const operation = useRef(0);
  const inFlight = useRef(false);

  const reload = useCallback(async () => {
    if (inFlight.current) return;
    const token = ++operation.current;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      const next = await getDesktopRoomTitleColor(roomId);
      if (operation.current === token) setSnapshot(next);
    } catch {
      if (operation.current === token) {
        setFailed(true);
        setMessage('The room title color could not be loaded. Try again.');
      }
    } finally {
      if (operation.current === token) { inFlight.current = false; setBusy(false); }
    }
  }, [roomId]);

  useEffect(() => {
    inFlight.current = false;
    setSnapshot(null);
    void reload();
    return () => { operation.current += 1; inFlight.current = false; };
  }, [reload]);

  const save = useCallback(async (color: string | null) => {
    if (inFlight.current || !snapshot?.canManage || snapshot.roomId !== roomId.toLowerCase()) return;
    const token = ++operation.current;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      const next = await updateDesktopRoomTitleColor(roomId, color);
      if (operation.current === token) {
        setSnapshot(next);
        setMessage(next.color ? 'Room title color saved.' : 'Room title color reset.');
      }
    } catch {
      if (operation.current === token) {
        setFailed(true);
        setMessage('The room title color could not be saved. Try again.');
      }
    } finally {
      if (operation.current === token) { inFlight.current = false; setBusy(false); }
    }
  }, [roomId, snapshot]);

  return { snapshot, busy, message, failed, reload, save };
}

export type DesktopRoomTitleColorState = ReturnType<typeof useDesktopRoomTitleColor>;
