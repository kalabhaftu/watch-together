'use client';

import { useEffect, useRef } from 'react';

const NORMAL_REFRESH_MS = 30_000;
const FIRST_RETRY_MS = 5_000;

function retryDelayWithJitter(delay: number): number {
  return Math.min(NORMAL_REFRESH_MS, Math.round(delay * (0.75 + Math.random() * 0.5)));
}

export function useRoomPlaybackRefreshTimer({
  enabled,
  interrupted,
  refresh,
}: {
  enabled: boolean;
  interrupted: boolean;
  refresh(): Promise<void>;
}) {
  const retryDelay = useRef(FIRST_RETRY_MS);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let timer: number;
    if (!interrupted) retryDelay.current = FIRST_RETRY_MS;

    function schedule() {
      timer = window.setTimeout(async () => {
        const visible = document.visibilityState === 'visible';
        if (visible) await refresh();
        if (cancelled) return;
        if (visible && interrupted) retryDelay.current = Math.min(retryDelay.current * 2, NORMAL_REFRESH_MS);
        schedule();
      }, interrupted ? retryDelayWithJitter(retryDelay.current) : NORMAL_REFRESH_MS);
    }

    schedule();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [enabled, interrupted, refresh]);
}
