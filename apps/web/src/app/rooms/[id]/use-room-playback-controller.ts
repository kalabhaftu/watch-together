'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  readPlaybackResponse,
  readQueueItemResponse,
  readRoomQueue,
  roomRequest,
  RoomRequestError,
  type PlaybackResponse,
  type PlaybackSnapshot,
  type RoomQueue,
} from '../../rooms-client';

type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'paused' | 'fallback';
type LoadState = 'loading' | 'ready' | 'signed-out' | 'no-access' | 'unavailable';
type Command =
  | { command: 'load'; sourceUrl: string; title: string }
  | { command: 'play' | 'pause' }
  | { command: 'seek'; positionMs: number }
  | { command: 'rate'; playbackRate: number }
  | { command: 'loop'; loop: boolean };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function mediaUrl(value: string): string | null {
  if (value.length > 2_048) return null;
  try {
    const url = new URL(value.trim());
    if (url.username || url.password) return null;
    if (url.protocol === 'https:' && url.hostname) return url.toString();
    if (
      process.env.NODE_ENV === 'development' &&
      url.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    ) {
      return url.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function inferTitle(sourceUrl: string): string {
  try {
    const url = new URL(sourceUrl);
    const tail = url.pathname.split('/').filter(Boolean).at(-1);
    if (tail) {
      const decoded = decodeURIComponent(tail).replace(/\.[a-z0-9]{1,8}$/i, '').trim();
      if (decoded) return decoded.slice(0, 120);
    }
    return url.hostname;
  } catch {
    return 'Media';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function serverTimeFromEvent(data: unknown): number | null {
  if (!isRecord(data) || typeof data.serverTime !== 'string') return null;
  const parsed = Date.parse(data.serverTime);
  return Number.isFinite(parsed) ? parsed : null;
}

function messageFor(error: unknown, fallback: string): string {
  return error instanceof RoomRequestError ? error.message : fallback;
}

function readEventData(event: Event): unknown | null {
  if (!(event instanceof MessageEvent) || typeof event.data !== 'string' || event.data.length > 1024 * 1024) return null;
  try {
    return JSON.parse(event.data) as unknown;
  } catch {
    return null;
  }
}

export function useRoomPlaybackController({ roomId, role }: { roomId: string; role: string }) {
  const playbackRef = useRef<PlaybackSnapshot | null>(null);
  const queueRef = useRef<RoomQueue | null>(null);
  const serverOffsetRef = useRef(0);
  const selectedItemRef = useRef('');
  const eventSourceRef = useRef<EventSource | null>(null);
  const streamDisabledRef = useRef(false);
  const openStreamRef = useRef<() => void>(() => {});
  const refreshInFlightRef = useRef(false);
  const refreshPendingRef = useRef(false);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [playback, setPlayback] = useState<PlaybackSnapshot | null>(null);
  const [queue, setQueue] = useState<RoomQueue | null>(null);
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const [sourceUrlInput, setSourceUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [selectedItemId, setSelectedItemId] = useState('');
  const [rateInput, setRateInput] = useState('1');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const isOwner = role === 'owner';

  const getPlaybackSnapshot = useCallback(() => playbackRef.current, []);
  const getServerOffsetMs = useCallback(() => serverOffsetRef.current, []);
  const getSelectedItem = useCallback(() => {
    const selectedId = selectedItemRef.current;
    return queueRef.current?.items.find((item) => item.id === selectedId) ?? null;
  }, []);

  const acceptPlayback = useCallback((result: PlaybackResponse, receivedAt = Date.now()) => {
    serverOffsetRef.current = Date.parse(result.serverTime) - receivedAt;
    const next = result.playback;
    const current = playbackRef.current;
    if (current && next && current.revision > next.revision) return;
    playbackRef.current = next;
    setPlayback(next);
    setRateInput(String(next?.playbackRate ?? 1));
  }, []);

  const acceptQueue = useCallback((next: RoomQueue) => {
    const current = queueRef.current;
    if (current && current.revision > next.revision) return;
    queueRef.current = next;
    setQueue(next);
    if (!selectedItemRef.current && next.items.length > 0) {
      selectedItemRef.current = next.items[0]!.id;
      setSelectedItemId(next.items[0]!.id);
    }
  }, []);

  useEffect(() => { selectedItemRef.current = selectedItemId; }, [selectedItemId]);

  const loadPlayback = useCallback(async () => {
    const sentAt = Date.now();
    const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/playback`, 'GET');
    const receivedAt = Date.now();
    const parsed = readPlaybackResponse(result, roomId);
    if (!parsed) throw new RoomRequestError('The playback service returned an unexpected response.', 502);
    acceptPlayback(parsed, sentAt + (receivedAt - sentAt) / 2);
  }, [acceptPlayback, roomId]);

  const loadQueue = useCallback(async () => {
    const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/queue`, 'GET');
    const parsed = readRoomQueue(result, roomId);
    if (!parsed) throw new RoomRequestError('The queue service returned an unexpected response.', 502);
    acceptQueue(parsed);
  }, [acceptQueue, roomId]);

  const refresh = useCallback(async () => {
    if (streamDisabledRef.current) return;
    if (refreshInFlightRef.current) {
      refreshPendingRef.current = true;
      return;
    }
    refreshInFlightRef.current = true;
    setMessage('');
    try {
      const results = await Promise.allSettled([loadPlayback(), loadQueue()]);
      if (streamDisabledRef.current) return;
      const failures = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
      const failure = failures.find((result) => result.reason instanceof RoomRequestError && result.reason.status === 401)
        ?? failures.find((result) => result.reason instanceof RoomRequestError && result.reason.status === 404)
        ?? failures[0];
      if (failure) {
        if (failure.reason instanceof RoomRequestError && failure.reason.status === 401) {
          streamDisabledRef.current = true;
          refreshPendingRef.current = false;
          eventSourceRef.current?.close();
          eventSourceRef.current = null;
          setLoadState('signed-out');
          return;
        }
        if (failure.reason instanceof RoomRequestError && failure.reason.status === 404) {
          streamDisabledRef.current = true;
          refreshPendingRef.current = false;
          eventSourceRef.current?.close();
          eventSourceRef.current = null;
          setLoadState('no-access');
          setMessage('Your access to this room has ended.');
          return;
        }
        setLoadState('unavailable');
        setMessage(messageFor(failure.reason, 'Could not load room playback.'));
        return;
      }
      setLoadState('ready');
      openStreamRef.current();
    } finally {
      refreshInFlightRef.current = false;
      if (refreshPendingRef.current && !streamDisabledRef.current) {
        refreshPendingRef.current = false;
        queueMicrotask(() => { void refresh(); });
      } else {
        refreshPendingRef.current = false;
      }
    }
  }, [loadPlayback, loadQueue]);

  useEffect(() => {
    if (!UUID_PATTERN.test(roomId)) {
      setLoadState('unavailable');
      setMessage('This room link is invalid.');
      return;
    }
    void refresh();
    let disposed = false;
    let events: EventSource | null = null;

    const closeEvents = () => {
      const current = eventSourceRef.current;
      events = null;
      current?.close();
      if (eventSourceRef.current === current) eventSourceRef.current = null;
    };

    const openEvents = () => {
      if (disposed || streamDisabledRef.current || document.visibilityState !== 'visible' || eventSourceRef.current) return;
      if (typeof EventSource === 'undefined') {
        setConnection('fallback');
        return;
      }
      try {
        events = new EventSource(`/api/rooms/${encodeURIComponent(roomId)}/playback/events`, { withCredentials: true });
      } catch {
        setConnection('fallback');
        return;
      }
      eventSourceRef.current = events;
      const current = events;
      current.onopen = () => {
        if (disposed || eventSourceRef.current !== current) return;
        setConnection('connected');
      };
      current.onerror = () => {
        if (!disposed && eventSourceRef.current === current) setConnection('reconnecting');
      };
      current.addEventListener('snapshot', (event) => {
        const payload = readEventData(event);
        const parsed = readPlaybackResponse(payload, roomId);
        if (parsed) acceptPlayback(parsed);
      });
      current.addEventListener('queue', (event) => {
        const parsed = readRoomQueue(readEventData(event), roomId);
        if (parsed) acceptQueue(parsed);
      });
      current.addEventListener('heartbeat', (event) => {
        const serverTime = serverTimeFromEvent(readEventData(event));
        if (serverTime !== null) serverOffsetRef.current = serverTime - Date.now();
      });
      current.addEventListener('access-revoked', () => {
        if (eventSourceRef.current !== current) return;
        streamDisabledRef.current = true;
        refreshPendingRef.current = false;
        closeEvents();
        setLoadState('no-access');
        setMessage('Your access to this room has ended.');
      });
    };

    openStreamRef.current = openEvents;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setConnection('connecting');
        openEvents();
        if (!streamDisabledRef.current) void refresh();
      } else {
        closeEvents();
        setConnection('paused');
      }
    };

    openEvents();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !streamDisabledRef.current) void refresh();
    }, 30_000);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      disposed = true;
      openStreamRef.current = () => {};
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      closeEvents();
    };
  }, [acceptPlayback, acceptQueue, refresh, roomId]);

  async function runCommand(command: Command) {
    if (!isOwner || busy) return false;
    setBusy(true);
    setMessage('');
    const expectedRevision = playbackRef.current?.revision ?? 0;
    try {
      const result = await roomRequest(
        `/api/rooms/${encodeURIComponent(roomId)}/playback/command`,
        'POST',
        { expectedRevision, ...command },
      );
      const parsed = readPlaybackResponse(result, roomId);
      if (!parsed) throw new RoomRequestError('The playback service returned an unexpected response.', 502);
      acceptPlayback(parsed);
      return true;
    } catch (error) {
      if (error instanceof RoomRequestError && error.status === 409) {
        await Promise.allSettled([loadPlayback(), loadQueue()]);
        setMessage('Playback changed in the room. The latest state is shown; try your action again.');
      } else {
        setMessage(messageFor(error, 'Playback command could not be sent.'));
      }
      setRateInput(String(playbackRef.current?.playbackRate ?? 1));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function addQueueItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isOwner || busy) return;
    const sourceUrl = mediaUrl(sourceUrlInput.trim());
    if (!sourceUrl) {
      setMessage('Use a direct HTTPS media URL. HTTP is allowed only for localhost during development.');
      return;
    }
    const title = titleInput.trim() || inferTitle(sourceUrl);
    setBusy(true);
    setMessage('');
    try {
      const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/queue`, 'POST', { sourceUrl, title });
      const created = readQueueItemResponse(result, roomId);
      if (!created) throw new RoomRequestError('The queue service returned an unexpected response.', 502);
      setSourceUrlInput('');
      setTitleInput('');
      selectedItemRef.current = created.item.id;
      setSelectedItemId(created.item.id);
      await loadQueue();
    } catch (error) {
      setMessage(messageFor(error, 'Could not add this URL to the queue.'));
    } finally {
      setBusy(false);
    }
  }

  async function nextItem() {
    if (!isOwner || busy) return;
    setBusy(true);
    setMessage('');
    try {
      const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/queue/next`, 'POST', {
        expectedRevision: playbackRef.current?.revision ?? 0,
      });
      const parsed = readPlaybackResponse(result, roomId);
      if (!parsed) throw new RoomRequestError('The playback service returned an unexpected response.', 502);
      acceptPlayback(parsed);
      await loadQueue();
    } catch (error) {
      if (error instanceof RoomRequestError && error.status === 409) {
        await Promise.allSettled([loadPlayback(), loadQueue()]);
        setMessage('Playback changed in the room. The latest state is shown; try Next again.');
      } else {
        setMessage(messageFor(error, 'Could not advance the queue.'));
      }
    } finally {
      setBusy(false);
    }
  }

  async function changeQueueItem(itemId: string, action: 'remove' | 'move', direction?: 'up' | 'down') {
    if (!isOwner || busy || !UUID_PATTERN.test(itemId)) return;
    setBusy(true);
    setMessage('');
    try {
      const expectedRevision = queueRef.current?.revision ?? 0;
      const body: Record<string, string | number | boolean> = action === 'move' && direction
        ? { expectedRevision, direction }
        : { expectedRevision };
      const result = await roomRequest(
        `/api/rooms/${encodeURIComponent(roomId)}/queue/${encodeURIComponent(itemId)}/${action}`,
        'POST',
        body,
      );
      const parsed = readRoomQueue(result, roomId);
      if (!parsed) throw new RoomRequestError('The queue service returned an unexpected response.', 502);
      acceptQueue(parsed);
      if (selectedItemId === itemId && !parsed.items.some((item) => item.id === itemId)) {
        selectedItemRef.current = '';
        setSelectedItemId('');
      }
    } catch (error) {
      if (error instanceof RoomRequestError && error.status === 409) {
        await loadQueue();
        setMessage('The queue changed in the room. The latest order is shown; try again.');
      } else {
        setMessage(messageFor(error, 'Could not update the queue.'));
      }
    } finally {
      setBusy(false);
    }
  }

  function retry() {
    streamDisabledRef.current = false;
    void refresh();
  }

  return {
    loadState,
    playback,
    queue,
    connection,
    getServerOffsetMs,
    getPlaybackSnapshot,
    isOwner,
    message,
    setMessage,
    busy,
    sourceUrlInput,
    setSourceUrlInput,
    titleInput,
    setTitleInput,
    selectedItemId,
    setSelectedItemId,
    getSelectedItem,
    rateInput,
    setRateInput,
    refresh,
    retry,
    runCommand,
    addQueueItem,
    nextItem,
    changeQueueItem,
  };
}
