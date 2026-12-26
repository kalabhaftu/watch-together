'use client';

import { useEffect, useRef, useState } from 'react';
import { loadRoomMessagePlaybackTimes, RoomMessagePlaybackTimeRequestError } from './room-message-playback-time-client';

const RETRY_DELAYS_MS = [1_000, 2_000, 4_000];
const RATE_LIMIT_DELAYS_MS = [15_000, 30_000, 45_000];

function waitForRetry(delay: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted || delay <= 0) { resolve(); return; }
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, delay);
    signal.addEventListener('abort', finish, { once: true });
  });
}

function retryable(error: unknown): boolean {
  return error instanceof TypeError || (error instanceof RoomMessagePlaybackTimeRequestError &&
    (error.status === 408 || error.status === 425 || error.status === 429 || error.status >= 500));
}

export function useRoomMessagePlaybackTimes(roomId: string, ids: readonly string[], enabled: boolean) {
  const cache = useRef(new Map<string, number | null>());
  const cacheRoom = useRef(roomId);
  const retryAfter = useRef(0);
  const [snapshot, setSnapshot] = useState<{ roomId: string; times: ReadonlyMap<string, number | null> }>(
    () => ({ roomId, times: new Map() }),
  );
  const [refresh, setRefresh] = useState(0);
  const idsKey = ids.join(',');

  useEffect(() => {
    if (!enabled) return;
    // Missing entries can reflect a blocked sender. Recheck them when the window returns.
    const refreshMissing = () => {
      for (const [id, time] of cache.current) if (time === null) cache.current.delete(id);
      setRefresh((value) => value + 1);
    };
    window.addEventListener('focus', refreshMissing);
    return () => window.removeEventListener('focus', refreshMissing);
  }, [enabled]);

  useEffect(() => {
    if (cacheRoom.current !== roomId || !enabled) {
      cache.current.clear();
      cacheRoom.current = roomId;
      retryAfter.current = 0;
    }
    if (!enabled) {
      setSnapshot({ roomId, times: new Map() });
      return;
    }
    const controller = new AbortController();
    const visibleIds = new Set(idsKey.split(',').filter(Boolean).map((id) => id.toLowerCase()));
    // Removed messages may have been blocked or deleted. Discard their cached values.
    for (const id of cache.current.keys()) if (!visibleIds.has(id)) cache.current.delete(id);
    setSnapshot({ roomId, times: new Map(cache.current) });
    const missing = [...visibleIds].filter((id) => !cache.current.has(id));

    async function load() {
      for (let start = 0; start < missing.length && !controller.signal.aborted; start += 50) {
        const batch = missing.slice(start, start + 50);
        for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
          await waitForRetry(Math.max(0, retryAfter.current - Date.now()), controller.signal);
          if (controller.signal.aborted) return;
          try {
            const items = await loadRoomMessagePlaybackTimes(roomId, batch, controller.signal);
            if (controller.signal.aborted) return;
            for (const id of batch) cache.current.set(id, null);
            for (const item of items) cache.current.set(item.messageId, item.positionMs);
            setSnapshot({ roomId, times: new Map(cache.current) });
            break;
          } catch (error) {
            if (controller.signal.aborted || !retryable(error)) return;
            const delays = error instanceof RoomMessagePlaybackTimeRequestError && error.status === 429
              ? RATE_LIMIT_DELAYS_MS : RETRY_DELAYS_MS;
            // Keep the cooldown across effect restarts when new messages arrive.
            retryAfter.current = Date.now() + delays[Math.min(attempt, delays.length - 1)];
            if (attempt === RETRY_DELAYS_MS.length) return;
          }
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [roomId, idsKey, enabled, refresh]);

  return enabled && snapshot.roomId === roomId ? snapshot.times : new Map<string, number | null>();
}
