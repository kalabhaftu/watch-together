'use client';

import { useEffect, useState } from 'react';
import type { RoomActivityKind } from '../../../../../../packages/contracts/room-activities';
import { readRoomPlayActivityResponse } from '../../../../../../packages/contracts/room-play-activity-validation';

export function useRoomActivityAvailability(roomId: string, paused: boolean) {
  const [kind, setKind] = useState<RoomActivityKind | null>(null);

  useEffect(() => {
    if (paused) return;
    let alive = true;
    let pending = false;
    let stopped = false;
    let timer: number | undefined;
    const refresh = async () => {
      if (!alive || pending || stopped || document.hidden) return;
      pending = true;
      let delay = 8000;
      try {
        const response = await fetch('/api/rooms/' + encodeURIComponent(roomId) + '/activities/current', { cache: 'no-store' });
        if ([401, 403, 404].includes(response.status)) {
          stopped = true;
          if (alive) setKind(null);
        } else if (response.ok) {
          const data = readRoomPlayActivityResponse(await response.json());
          if (alive && data) setKind(data.session?.kind ?? null);
        } else delay = 20000;
      } catch { delay = 20000; }
      finally {
        pending = false;
        if (alive && !stopped) timer = window.setTimeout(() => void refresh(), delay);
      }
    };
    const onVisible = () => {
      if (!document.hidden) {
        window.clearTimeout(timer);
        void refresh();
      }
    };
    void refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [roomId, paused]);

  return kind;
}
