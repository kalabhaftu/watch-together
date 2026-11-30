'use client';

import { useEffect } from 'react';

const HEARTBEAT_INTERVAL_MS = 30_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function PresenceHeartbeat({ roomId }: { roomId?: string }) {
  useEffect(() => {
    let stopped = false;
    let unauthenticated = false;
    let roomForbidden = false;
    const targetRoomId = roomId && UUID_PATTERN.test(roomId) ? roomId : null;
    let timer: number | undefined;
    let wakeWaiter: (() => void) | undefined;

    const visible = () => document.visibilityState === 'visible';
    function wait(milliseconds: number) {
      return new Promise<void>((resolve) => {
        timer = window.setTimeout(() => {
          timer = undefined;
          wakeWaiter = undefined;
          resolve();
        }, milliseconds);
        wakeWaiter = () => {
          if (timer !== undefined) window.clearTimeout(timer);
          timer = undefined;
          wakeWaiter = undefined;
          resolve();
        };
      });
    }

    async function send(selectedRoomId: string | null = targetRoomId): Promise<void> {
      const response = await fetch('/api/presence/heartbeat', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: selectedRoomId }),
        signal: AbortSignal.timeout(8_000),
      });
      if (response.status === 401) {
        unauthenticated = true;
      }
      if (response.status === 403) roomForbidden = true;
      if (response.status === 404 && selectedRoomId !== null) await send(null);
    }

    async function pulse() {
      try {
        await send();
      } catch {
        // Transient network errors are retried on the next heartbeat.
      }
    }

    async function runWithLock() {
      const locks = navigator.locks;
      while (!stopped && !unauthenticated && !roomForbidden) {
        if (!visible()) {
          await wait(HEARTBEAT_INTERVAL_MS);
          continue;
        }
        let acquired = false;
        try {
          await locks.request('watch-presence-heartbeat', { ifAvailable: true, mode: 'exclusive' }, async (lock) => {
            if (!lock) return;
            acquired = true;
            while (!stopped && !unauthenticated && !roomForbidden && visible()) {
              await pulse();
              if (!stopped && !unauthenticated && !roomForbidden && visible()) await wait(HEARTBEAT_INTERVAL_MS);
            }
          });
        } catch {
          await runFallback();
          return;
        }
        if (!acquired && !stopped && !unauthenticated && !roomForbidden) await wait(5_000);
      }
    }

    async function runFallback() {
      while (!stopped && !unauthenticated && !roomForbidden) {
        if (visible()) await pulse();
        await wait(HEARTBEAT_INTERVAL_MS);
      }
    }

    const onVisibility = () => wakeWaiter?.();
    document.addEventListener('visibilitychange', onVisibility);
    if ('locks' in navigator) void runWithLock();
    else void runFallback();

    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', onVisibility);
      wakeWaiter?.();
    };
  }, [roomId]);

  return null;
}
