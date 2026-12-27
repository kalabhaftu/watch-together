'use client';

import { useEffect, useState } from 'react';
import type { RoomActivitySession } from '../../../../../../packages/contracts/room-activities';
import { readRoomPlayActivityResponse } from '../../../../../../packages/contracts/room-play-activity-validation';

export function useRoomActivityAvailability(roomId: string, paused: boolean) {
  const [session, setSession] = useState<RoomActivitySession | null>(null);

  useEffect(() => {
    if (paused) return;
    let alive = true;
    let pending = false;
    let stopped = false;
    let timer: number | undefined;
    const refresh = async () => {
      if (!alive || pending || stopped || document.hidden) return;
      pending = true;
      let delay = 3000;
      try {
        const response = await fetch('/api/rooms/' + encodeURIComponent(roomId) + '/activities/current', { cache: 'no-store' });
        if ([401, 403, 404].includes(response.status)) {
          stopped = true;
          if (alive) setSession(null);
        } else if (response.ok) {
          const data = readRoomPlayActivityResponse(await response.json());
          if (alive && data) setSession(previous => previous?.id === data.session?.id && previous?.revision === data.session?.revision
            ? previous : data.session);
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
    const onChanged = (event: Event) => {
      if (event instanceof CustomEvent && event.detail === roomId) {
        window.clearTimeout(timer);
        void refresh();
      }
    };
    void refresh();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('watch:room-activity-changed', onChanged);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('watch:room-activity-changed', onChanged);
    };
  }, [roomId, paused]);

  return session;
}
