'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type PlaybackConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'paused' | 'fallback';

type RoomPlaybackEventsOptions = {
  roomId: string;
  enabled: boolean;
  canOpen(): boolean;
  onSnapshot(payload: unknown): void;
  onQueue(payload: unknown): void;
  onMembersChanged(): void;
  onHeartbeat(serverTime: number | null): void;
  onAccessRevoked(): void;
  onVisible(): void;
};

type EventHandlers = Omit<RoomPlaybackEventsOptions, 'roomId' | 'enabled'>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readEventData(event: Event): unknown | null {
  if (!(event instanceof MessageEvent) || typeof event.data !== 'string' || event.data.length > 1024 * 1024) return null;
  try {
    return JSON.parse(event.data) as unknown;
  } catch {
    return null;
  }
}

function serverTimeFromEvent(data: unknown): number | null {
  if (!isRecord(data) || typeof data.serverTime !== 'string') return null;
  const parsed = Date.parse(data.serverTime);
  return Number.isFinite(parsed) ? parsed : null;
}

export function useRoomPlaybackEvents({ roomId, enabled, ...handlers }: RoomPlaybackEventsOptions) {
  const eventSourceRef = useRef<EventSource | null>(null);
  const activeRoomIdRef = useRef<string | null>(null);
  const handlersRef = useRef<EventHandlers>(handlers);
  const [connection, setConnection] = useState<PlaybackConnectionState>('connecting');

  handlersRef.current = handlers;

  const close = useCallback(() => {
    const current = eventSourceRef.current;
    current?.close();
    if (eventSourceRef.current === current) eventSourceRef.current = null;
  }, []);

  const open = useCallback(() => {
    if (activeRoomIdRef.current !== roomId || !enabled || !handlersRef.current.canOpen() || document.visibilityState !== 'visible' || eventSourceRef.current) return;
    if (typeof EventSource === 'undefined') {
      setConnection('fallback');
      return;
    }

    let events: EventSource;
    try {
      events = new EventSource(`/api/rooms/${encodeURIComponent(roomId)}/playback/events`, { withCredentials: true });
    } catch {
      setConnection('fallback');
      return;
    }

    eventSourceRef.current = events;
    const current = events;
    current.onopen = () => {
      if (eventSourceRef.current === current) setConnection('connected');
    };
    current.onerror = () => {
      if (eventSourceRef.current === current) setConnection('reconnecting');
    };
    current.addEventListener('snapshot', (event) => {
      if (eventSourceRef.current === current) handlersRef.current.onSnapshot(readEventData(event));
    });
    current.addEventListener('queue', (event) => {
      if (eventSourceRef.current === current) handlersRef.current.onQueue(readEventData(event));
    });
    current.addEventListener('members', () => {
      if (eventSourceRef.current === current) handlersRef.current.onMembersChanged();
    });
    current.addEventListener('heartbeat', (event) => {
      if (eventSourceRef.current === current) handlersRef.current.onHeartbeat(serverTimeFromEvent(readEventData(event)));
    });
    current.addEventListener('access-revoked', () => {
      if (eventSourceRef.current !== current) return;
      close();
      handlersRef.current.onAccessRevoked();
    });
  }, [close, enabled, roomId]);

  useEffect(() => {
    if (!enabled) {
      activeRoomIdRef.current = null;
      close();
      return;
    }
    activeRoomIdRef.current = roomId;

    const onVisibilityChange = () => {
      if (activeRoomIdRef.current !== roomId) return;
      if (document.visibilityState === 'visible') {
        setConnection('connecting');
        open();
        if (handlersRef.current.canOpen()) handlersRef.current.onVisible();
      } else {
        close();
        setConnection('paused');
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      if (activeRoomIdRef.current === roomId) activeRoomIdRef.current = null;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      close();
    };
  }, [close, enabled, open, roomId]);

  return { connection, open, close };
}
