'use client';

import { useEffect } from 'react';

const HEARTBEAT_INTERVAL_MS = 30_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function createPresenceClientId(): string {
  // getRandomValues is available on HTTP LAN previews where randomUUID may not be.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function PresenceHeartbeat({ roomId }: { roomId?: string }) {
  useEffect(() => {
    let stopped = false;
    let unauthenticated = false;
    const targetRoomId = roomId && UUID_PATTERN.test(roomId) ? roomId : null;
    const clientId = targetRoomId ? createPresenceClientId() : null;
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
        body: JSON.stringify({ roomId: selectedRoomId, ...(selectedRoomId && clientId ? { clientId } : {}) }),
        signal: AbortSignal.timeout(8_000),
      });
      if (response.status === 401) {
        unauthenticated = true;
      }
      // A 403 can be a transient origin/configuration mismatch or a stale room
      // membership; keep retrying so presence recovers without a reload.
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
      while (!stopped && !unauthenticated) {
        if (!visible()) {
          await wait(HEARTBEAT_INTERVAL_MS);
          continue;
        }
        let acquired = false;
        try {
          await locks.request('watch-presence-heartbeat', { ifAvailable: true, mode: 'exclusive' }, async (lock) => {
            if (!lock) return;
            acquired = true;
            while (!stopped && !unauthenticated && visible()) {
              await pulse();
              if (!stopped && !unauthenticated && visible()) await wait(HEARTBEAT_INTERVAL_MS);
            }
          });
        } catch {
          await runFallback();
          return;
        }
        if (!acquired && !stopped && !unauthenticated) await wait(5_000);
      }
    }

    async function runFallback() {
      while (!stopped && !unauthenticated) {
        if (visible()) await pulse();
        await wait(HEARTBEAT_INTERVAL_MS);
      }
    }

    // Room leases are per tab. A global browser lock would let a different
    // room or a non-room tab suppress this room's heartbeats.
    async function runRoom() {
      while (!stopped && !unauthenticated) {
        if (visible()) await pulse();
        await wait(HEARTBEAT_INTERVAL_MS);
      }
    }

    function leaveRoom() {
      if (!targetRoomId || !clientId) return;
      void fetch('/api/presence/heartbeat', {
        method: 'POST', credentials: 'same-origin', keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: targetRoomId, clientId, leave: true }),
      }).catch(() => {});
    }

    const onVisibility = () => wakeWaiter?.();
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      if (wakeWaiter) wakeWaiter();
      else if (targetRoomId && !stopped && !unauthenticated && visible()) void pulse();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', leaveRoom);
    window.addEventListener('pageshow', onPageShow);
    if (targetRoomId) void runRoom();
    else if ('locks' in navigator) void runWithLock();
    else void runFallback();

    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', leaveRoom);
      window.removeEventListener('pageshow', onPageShow);
      leaveRoom();
      wakeWaiter?.();
    };
  }, [roomId]);

  return null;
}
