import { useCallback, useEffect, useRef, useState } from 'react';
import { loadDesktopRoomActivity } from './desktop-room-activity-client';
import type { RoomActivityEvent } from './desktop-room-activity-contract';

type ActivityState = 'loading' | 'ready' | 'unavailable';
const MAX_LOADED_EVENTS = 500;

function errorMessage(error: unknown): string {
  if (typeof error === 'string' && error.trim()) return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'Room activity could not be loaded. Try again.';
}

function appendOlderEvents(current: RoomActivityEvent[], incoming: RoomActivityEvent[]): RoomActivityEvent[] {
  const knownIds = new Set(current.map((event) => event.id));
  const olderEvents = incoming.filter((event) => !knownIds.has(event.id));
  return [...current, ...olderEvents].slice(0, MAX_LOADED_EVENTS);
}

export function useDesktopRoomActivity(roomId: string) {
  const [events, setEvents] = useState<RoomActivityEvent[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [state, setState] = useState<ActivityState>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState('');
  const mountedRef = useRef(false);
  const requestVersionRef = useRef(0);
  const requestBusyRef = useRef(false);

  const refresh = useCallback(async () => {
    if (requestBusyRef.current) return;
    requestBusyRef.current = true;
    const version = ++requestVersionRef.current;
    setRefreshing(true);
    setError('');
    try {
      const page = await loadDesktopRoomActivity(roomId);
      if (!mountedRef.current || version !== requestVersionRef.current) return;
      setEvents(page.events);
      setNextCursor(page.nextCursor);
      setState('ready');
    } catch (cause) {
      if (!mountedRef.current || version !== requestVersionRef.current) return;
      setError(errorMessage(cause));
      setState((current) => current === 'ready' ? current : 'unavailable');
    } finally {
      if (version === requestVersionRef.current) {
        requestBusyRef.current = false;
        if (mountedRef.current) setRefreshing(false);
      }
    }
  }, [roomId]);

  const loadOlder = useCallback(async () => {
    const cursor = nextCursor;
    if (!cursor || requestBusyRef.current) return;
    requestBusyRef.current = true;
    const version = requestVersionRef.current;
    setLoadingOlder(true);
    setError('');
    try {
      const page = await loadDesktopRoomActivity(roomId, cursor);
      if (!mountedRef.current || version !== requestVersionRef.current) return;
      setEvents((current) => appendOlderEvents(current, page.events));
      setNextCursor(page.nextCursor);
    } catch (cause) {
      if (!mountedRef.current || version !== requestVersionRef.current) return;
      setError(errorMessage(cause));
    } finally {
      if (version === requestVersionRef.current) {
        requestBusyRef.current = false;
        if (mountedRef.current) setLoadingOlder(false);
      }
    }
  }, [nextCursor, roomId]);

  useEffect(() => {
    mountedRef.current = true;
    void refresh();
    return () => {
      mountedRef.current = false;
      requestVersionRef.current += 1;
      requestBusyRef.current = false;
    };
  }, [refresh]);

  return { events, state, refreshing, loadingOlder, hasOlder: nextCursor !== null, error, refresh, loadOlder };
}
