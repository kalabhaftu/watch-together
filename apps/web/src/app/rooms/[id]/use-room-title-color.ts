'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomTitleColor } from '../../../../../../packages/contracts/room-title-color';
import { RoomRequestError } from '../../room-request';
import { getRoomTitleColor, updateRoomTitleColor } from './room-title-color-client';

export function useRoomTitleColor(rawRoomId: string | null) {
  const roomId = rawRoomId?.toLowerCase() ?? null;
  const [snapshot, setSnapshot] = useState<RoomTitleColor | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const generation = useRef(0);
  const inFlight = useRef(false);
  const saving = useRef(false);

  const reload = useCallback(async (background = false) => {
    if (!roomId || inFlight.current) return;
    const current = ++generation.current;
    inFlight.current = true;
    if (!background) { setBusy(true); setMessage(''); setFailed(false); }
    try {
      const result = await getRoomTitleColor(roomId);
      if (current !== generation.current) return;
      setSnapshot(result);
      setFailed(false);
      setMessage((previous) => !background || previous.startsWith('The ') ? '' : previous);
    } catch {
      if (current !== generation.current) return;
      setSnapshot(null);
      setFailed(true);
      setMessage('The room title color could not be loaded. Try again.');
    } finally {
      if (current === generation.current) { inFlight.current = false; setBusy(false); }
    }
  }, [roomId]);

  useEffect(() => {
    setSnapshot(null); setMessage(''); setFailed(false); setBusy(false);
    if (!roomId) return;
    void reload();
    const refresh = () => { if (document.visibilityState === 'visible') void reload(true); };
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      generation.current += 1;
      inFlight.current = false;
      saving.current = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [roomId, reload]);

  async function save(color: string | null): Promise<boolean> {
    if (!roomId || snapshot?.roomId !== roomId || !snapshot.canManage || saving.current) return false;
    const current = ++generation.current;
    inFlight.current = true;
    saving.current = true;
    setBusy(true); setMessage(''); setFailed(false);
    try {
      const result = await updateRoomTitleColor(roomId, color);
      if (current !== generation.current) return false;
      setSnapshot(result);
      setMessage(result.color ? 'Room title color saved.' : 'Room title color reset.');
      return true;
    } catch (error) {
      if (current !== generation.current) return false;
      setFailed(true);
      if (error instanceof RoomRequestError && error.status === 400) {
        setMessage('Enter a valid six-digit hex color.');
      } else {
        setSnapshot(null);
        setMessage('The update could not be confirmed. Reload the color before trying again.');
      }
      return false;
    } finally {
      if (current === generation.current) { inFlight.current = false; saving.current = false; setBusy(false); }
    }
  }

  const current = snapshot?.roomId === roomId ? snapshot : null;
  return { snapshot: current, color: current?.color ?? null, busy, message, failed, reload, save };
}

export type RoomTitleColorState = ReturnType<typeof useRoomTitleColor>;
