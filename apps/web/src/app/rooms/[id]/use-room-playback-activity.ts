'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { RoomPlaybackActivityEvent } from '../../../../../../packages/contracts/room-playback-activity';
import { loadRoomPlaybackActivity } from './room-playback-activity-client';

type ActivityState = {
  events: RoomPlaybackActivityEvent[];
  nextCursor: string | null;
  capped: boolean;
  gap: boolean;
  resumeCursor: string | null;
};
type ScrollAnchor = { key: string; top: number };
const EMPTY: ActivityState = { events: [], nextCursor: null, capped: false, gap: false, resumeCursor: null };
const MAX_LOADED_EVENTS = 1_000;

function captureAnchor(element: HTMLDivElement | null): ScrollAnchor | null {
  if (!element || element.scrollHeight - element.clientHeight - element.scrollTop < 48) return null;
  const top = element.getBoundingClientRect().top;
  const row = [...element.querySelectorAll<HTMLElement>('[data-virtual-key]')]
    .find((item) => item.getBoundingClientRect().bottom > top);
  return row?.dataset.virtualKey ? { key: row.dataset.virtualKey, top: row.getBoundingClientRect().top - top } : null;
}

function mergeEvents(previous: RoomPlaybackActivityEvent[], incoming: RoomPlaybackActivityEvent[]) {
  const byId = new Map(previous.map((event) => [event.id, event]));
  for (const event of incoming) byId.set(event.id, event);
  return [...byId.values()].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id.localeCompare(a.id));
}

export function useRoomPlaybackActivity(
  roomId: string, enabled: boolean, oldestChatTime: number | null, chatHistoryExhausted: boolean,
  scrollRef: RefObject<HTMLDivElement | null>,
) {
  const [state, setState] = useState<ActivityState>(EMPTY);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const data = useRef<ActivityState>(EMPTY);
  const active = useRef<AbortController | null>(null);
  const anchor = useRef<ScrollAnchor | null>(null);
  const oldest = useRef(oldestChatTime);
  oldest.current = oldestChatTime;

  const commit = useCallback((next: ActivityState) => {
    if (!anchor.current) anchor.current = captureAnchor(scrollRef.current);
    data.current = next;
    setState(next);
  }, [scrollRef]);

  useLayoutEffect(() => {
    const saved = anchor.current;
    anchor.current = null;
    const element = scrollRef.current;
    if (!saved || !element) return;
    const row = [...element.querySelectorAll<HTMLElement>('[data-virtual-key]')]
      .find((item) => item.dataset.virtualKey === saved.key);
    if (row) element.scrollTop += row.getBoundingClientRect().top - element.getBoundingClientRect().top - saved.top;
  }, [state, scrollRef]);

  const run = useCallback(async (mode: 'latest' | 'window' | 'older') => {
    if (!enabled || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    if (mode === 'older') setLoadingOlder(true);
    try {
      if (mode === 'latest') {
        const page = await loadRoomPlaybackActivity(roomId, null, controller.signal);
        if (controller.signal.aborted) return;
        const previous = data.current;
        const previousIds = new Set(previous.events.map((event) => event.id));
        const overlap = page.events.some((event) => previousIds.has(event.id));
        const merged = mergeEvents(previous.events, page.events);
        const capped = merged.length > MAX_LOADED_EVENTS;
        const gap = !overlap && previous.events.length > 0 && page.nextCursor !== null;
        commit({
          events: merged.slice(0, MAX_LOADED_EVENTS),
          nextCursor: capped ? null : overlap ? previous.nextCursor : page.nextCursor,
          capped: previous.capped || capped,
          gap: overlap ? previous.gap : gap,
          resumeCursor: overlap ? previous.resumeCursor : gap
            ? previous.gap ? previous.resumeCursor : previous.nextCursor : null,
        });
      }
      for (let count = 0; count < 3 && !controller.signal.aborted; count += 1) {
        const previous = data.current;
        const last = previous.events.at(-1);
        const needsWindow = previous.gap || (oldest.current !== null && (!last || Date.parse(last.createdAt) > oldest.current));
        if (!previous.nextCursor || previous.capped || (mode !== 'older' && !needsWindow)) break;
        const page = await loadRoomPlaybackActivity(roomId, previous.nextCursor, controller.signal);
        if (controller.signal.aborted) return;
        const merged = mergeEvents(previous.events, page.events);
        const capped = merged.length > MAX_LOADED_EVENTS;
        const existing = new Set(previous.events.map((event) => event.id));
        const gapClosed = previous.gap && page.events.some((event) => existing.has(event.id));
        commit({
          events: merged.slice(0, MAX_LOADED_EVENTS),
          nextCursor: capped ? null : gapClosed ? previous.resumeCursor : page.nextCursor,
          capped,
          gap: previous.gap && !gapClosed && page.nextCursor !== null && !capped,
          resumeCursor: gapClosed ? null : previous.resumeCursor,
        });
        if (mode === 'older') break;
      }
      if (!controller.signal.aborted) setUnavailable(false);
    } catch {
      if (!controller.signal.aborted) setUnavailable(true);
    } finally {
      if (active.current === controller) {
        active.current = null;
        if (!controller.signal.aborted) setLoadingOlder(false);
      }
    }
  }, [commit, enabled, roomId]);

  useEffect(() => {
    if (!enabled) {
      data.current = EMPTY;
      setState(EMPTY);
      setUnavailable(false);
      setLoadingOlder(false);
      return;
    }
    void run('latest');
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void run('latest');
    }, 30_000);
    const onVisible = () => { if (document.visibilityState === 'visible') void run('latest'); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active.current?.abort();
      active.current = null;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, run]);

  useEffect(() => { if (oldestChatTime !== null) void run('window'); }, [oldestChatTime, run]);

  const last = state.events.at(-1);
  const hasEarlier = Boolean(state.nextCursor && (chatHistoryExhausted || state.gap || (oldestChatTime !== null &&
    (!last || Date.parse(last.createdAt) > oldestChatTime))));
  return { ...state, hasEarlier, loadingOlder, unavailable, loadEarlier: () => void run('older'), retry: () => void run('latest') };
}
