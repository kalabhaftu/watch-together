import { useEffect, useState } from 'react';
import type { RoomPresenceMember } from '../../../packages/contracts/room-presence';
import { leaveDesktopRoomPresence, loadDesktopRoomPresence } from './desktop-room-presence-client';

const REFRESH_MS = 30_000;

export function useDesktopRoomPresence(roomId: string) {
  const [snapshot, setSnapshot] = useState<{ roomId: string; members: RoomPresenceMember[] } | null>(null);

  useEffect(() => {
    const clientId = crypto.randomUUID();
    let active = true;
    let version = 0;
    let leased = false;
    let tail: Promise<void> = Promise.resolve();
    const visible = () => document.visibilityState === 'visible';

    const refresh = () => {
      if (!active || !visible()) return;
      const request = ++version;
      tail = tail.then(async () => {
        if (!active || !visible() || request !== version) return;
        leased = true;
        try {
          const members = await loadDesktopRoomPresence(roomId, clientId);
          if (active && request === version && visible()) setSnapshot({ roomId, members });
        } catch {
          if (active && request === version) setSnapshot(null);
        }
      });
    };
    const leave = () => {
      ++version;
      tail = tail.then(async () => {
        if (!leased) return;
        leased = false;
        await leaveDesktopRoomPresence(roomId, clientId).catch(() => undefined);
      });
    };
    const onVisibility = () => {
      if (visible()) refresh();
      else { setSnapshot(null); leave(); }
    };
    const onOnline = () => refresh();
    refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    return () => {
      active = false;
      leave();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, [roomId]);

  return snapshot?.roomId === roomId ? snapshot.members : null;
}
