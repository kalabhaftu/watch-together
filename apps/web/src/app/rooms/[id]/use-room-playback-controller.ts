'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  readPlaybackResponse,
  readRoomQueue,
  type PlaybackResponse,
  type PlaybackSnapshot,
  type RoomQueue,
} from '../../playback-contracts';
import { roomRequest, RoomRequestError } from '../../room-request';
import { useRoomPlaybackEvents } from './use-room-playback-events';
import { useRoomPlaybackOwnerActions } from './use-room-playback-owner-actions';
import { useRoomPlaybackPermissions } from './use-room-playback-permissions';
import { useAutoDismiss } from './use-auto-dismiss';
import { loadRoomQueueSnapshot } from './room-queue-snapshot-client';
import { createPlaybackClockEstimate, recordPlaybackClockEvent, recordPlaybackClockRequest } from './playback-clock-estimate';
import { playbackNowMs } from './playback-sync-clock';
import { useRoomPlaybackCompletion } from './use-room-playback-completion';
import { useRoomPlaybackRefreshTimer } from './use-room-playback-refresh-timer';

type LoadState = 'loading' | 'ready' | 'signed-out' | 'no-access' | 'unavailable';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function messageFor(error: unknown, fallback: string): string {
  return error instanceof RoomRequestError ? error.message : fallback;
}

export function useRoomPlaybackController({ roomId, role }: { roomId: string; role: string }) {
  const playbackRef = useRef<PlaybackSnapshot | null>(null);
  const queueRef = useRef<RoomQueue | null>(null);
  const queueTagRef = useRef<{ roomId: string; tag: string } | null>(null);
  const activeRoomRef = useRef(roomId);
  activeRoomRef.current = roomId;
  const clockRef = useRef(createPlaybackClockEstimate());
  const selectedItemRef = useRef('');
  const streamDisabledRef = useRef(false);
  const refreshRef = useRef<() => void>(() => {});
  const refreshInFlightRef = useRef(false);
  const refreshPendingRef = useRef(false);
  const initializedRef = useRef(false);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [syncInterrupted, setSyncInterrupted] = useState(false);
  const [playback, setPlayback] = useState<PlaybackSnapshot | null>(null);
  const [queue, setQueue] = useState<RoomQueue | null>(null);
  const [selectedItemId, setSelectedItemId] = useState('');
  const [rateInput, setRateInput] = useState('1');
  const [message, setMessage] = useState('');
  useAutoDismiss(message, () => setMessage(''), 10_000);

  const isOwner = role === 'owner';
  const { canControlPlayback, refreshPermissions } = useRoomPlaybackPermissions(roomId, role);

  const getPlaybackSnapshot = useCallback(() => playbackRef.current, []);
  const getQueueSnapshot = useCallback(() => queueRef.current, []);
  const getServerOffsetMs = useCallback(() => clockRef.current.offsetMs, []);
  const getSelectedItem = useCallback(() => {
    const selectedId = selectedItemRef.current;
    return queueRef.current?.items.find((item) => item.id === selectedId) ?? null;
  }, []);
  const setSelectedQueueItemId = useCallback((value: string) => {
    selectedItemRef.current = value;
    setSelectedItemId(value);
  }, []);

  const acceptPlayback = useCallback((result: PlaybackResponse, timing?: { sentAt: number; receivedAt: number }) => {
    if (activeRoomRef.current !== roomId) return;
    if (timing) {
      clockRef.current = recordPlaybackClockRequest(clockRef.current, result.serverTime, timing.sentAt, timing.receivedAt);
    } else {
      clockRef.current = recordPlaybackClockEvent(clockRef.current, Date.parse(result.serverTime), playbackNowMs());
    }
    const next = result.playback;
    const current = playbackRef.current;
    // A playback row persists after its first load. Ignore an earlier empty response.
    if (current && (!next || current.revision > next.revision)) return;
    playbackRef.current = next;
    setPlayback(next);
    setRateInput(String(next?.playbackRate ?? 1));
  }, [roomId]);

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

  const canOpenEvents = useCallback(() => !streamDisabledRef.current, []);
  const onPlaybackEvent = useCallback(
    (payload: unknown) => {
      const parsed = readPlaybackResponse(payload, roomId);
      if (parsed) acceptPlayback(parsed);
    },
    [acceptPlayback, roomId],
  );
  const onQueueEvent = useCallback(
    (payload: unknown) => {
      const parsed = readRoomQueue(payload, roomId);
      if (parsed) acceptQueue(parsed);
    },
    [acceptQueue, roomId],
  );
  const onMembersChanged = useCallback(() => {
    window.dispatchEvent(new CustomEvent('watch:room-members-changed', { detail: roomId }));
  }, [roomId]);
  const onHeartbeat = useCallback((serverTime: number | null) => {
    if (serverTime !== null) clockRef.current = recordPlaybackClockEvent(clockRef.current, serverTime, playbackNowMs());
  }, []);
  const onAccessRevoked = useCallback(() => {
    streamDisabledRef.current = true;
    refreshPendingRef.current = false;
    initializedRef.current = false;
    setSyncInterrupted(false);
    setLoadState('no-access');
    setMessage('Your access to this room has ended.');
  }, []);
  const onEventResync = useCallback(() => {
    refreshRef.current();
  }, []);
  const {
    connection,
    open: openEvents,
    close: closeEvents,
  } = useRoomPlaybackEvents({
    roomId,
    enabled: UUID_PATTERN.test(roomId),
    canOpen: canOpenEvents,
    onSnapshot: onPlaybackEvent,
    onQueue: onQueueEvent,
    onMembersChanged,
    onHeartbeat,
    onAccessRevoked,
    onResync: onEventResync,
  });

  useEffect(() => {
    selectedItemRef.current = selectedItemId;
  }, [selectedItemId]);

  const loadPlayback = useCallback(async () => {
    const sentAt = playbackNowMs();
    const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/playback`, 'GET');
    const receivedAt = playbackNowMs();
    const parsed = readPlaybackResponse(result, roomId);
    if (!parsed) throw new RoomRequestError('The playback service returned an unexpected response.', 502);
    acceptPlayback(parsed, { sentAt, receivedAt });
  }, [acceptPlayback, roomId]);

  const loadQueue = useCallback(async () => {
    const previous = queueTagRef.current?.roomId === roomId ? queueTagRef.current.tag : undefined;
    const result = await loadRoomQueueSnapshot(roomId, previous);
    if (activeRoomRef.current !== roomId) return;
    queueTagRef.current = result.tag ? { roomId, tag: result.tag } : null;
    if (result.queue) acceptQueue(result.queue);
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
      const failure =
        failures.find((result) => result.reason instanceof RoomRequestError && result.reason.status === 401) ??
        failures.find((result) => result.reason instanceof RoomRequestError && result.reason.status === 404) ??
        failures[0];
      if (failure) {
        if (failure.reason instanceof RoomRequestError && failure.reason.status === 401) {
          streamDisabledRef.current = true;
          refreshPendingRef.current = false;
          initializedRef.current = false;
          setSyncInterrupted(false);
          closeEvents();
          setLoadState('signed-out');
          return;
        }
        if (failure.reason instanceof RoomRequestError && failure.reason.status === 404) {
          streamDisabledRef.current = true;
          refreshPendingRef.current = false;
          initializedRef.current = false;
          setSyncInterrupted(false);
          closeEvents();
          setLoadState('no-access');
          setMessage('Your access to this room has ended.');
          return;
        }
        if (initializedRef.current) {
          // Keep the mounted player and its last room state during a transient outage.
          setSyncInterrupted(true);
        } else {
          setLoadState('unavailable');
          setMessage(messageFor(failure.reason, 'Could not load room playback.'));
        }
        return;
      }
      initializedRef.current = true;
      setSyncInterrupted(false);
      setLoadState('ready');
      openEvents();
    } finally {
      refreshInFlightRef.current = false;
      if (refreshPendingRef.current && !streamDisabledRef.current) {
        refreshPendingRef.current = false;
        queueMicrotask(() => {
          void refresh();
        });
      } else {
        refreshPendingRef.current = false;
      }
    }
  }, [closeEvents, loadPlayback, loadQueue, openEvents]);

  const ownerActions = useRoomPlaybackOwnerActions({
    roomId,
    isOwner,
    canControlPlayback,
    refreshPermissions,
    getPlaybackSnapshot,
    getQueueSnapshot,
    selectedItemId,
    setSelectedItemId: setSelectedQueueItemId,
    setRateInput,
    acceptPlayback,
    acceptQueue,
    loadPlayback,
    loadQueue,
    setMessage,
  });
  const completePlayback = useRoomPlaybackCompletion({
    roomId, isOwner, getPlaybackSnapshot, acceptPlayback, loadPlayback, loadQueue,
    pause: ownerActions.runCommand, setMessage,
  });

  refreshRef.current = () => {
    void refresh();
  };

  useEffect(() => {
    if (!UUID_PATTERN.test(roomId)) {
      setLoadState('unavailable');
      setMessage('This room link is invalid.');
      return;
    }
    void refresh();
    openEvents();
  }, [openEvents, refresh, roomId]);

  useRoomPlaybackRefreshTimer({
    enabled: UUID_PATTERN.test(roomId) && loadState !== 'signed-out' && loadState !== 'no-access',
    interrupted: syncInterrupted || loadState === 'unavailable',
    refresh,
  });

  function retry() {
    streamDisabledRef.current = false;
    void refresh();
  }

  return {
    loadState,
    syncInterrupted,
    playback,
    queue,
    connection,
    getServerOffsetMs,
    getPlaybackSnapshot,
    isOwner,
    canControlPlayback,
    message,
    setMessage,
    selectedItemId,
    setSelectedItemId: setSelectedQueueItemId,
    getSelectedItem,
    rateInput,
    setRateInput,
    busy: ownerActions.busy,
    sourceUrlInput: ownerActions.sourceUrlInput,
    setSourceUrlInput: ownerActions.setSourceUrlInput,
    titleInput: ownerActions.titleInput,
    setTitleInput: ownerActions.setTitleInput,
    refresh,
    retry,
    runCommand: ownerActions.runCommand,
    completePlayback,
    loadLink: ownerActions.loadLink,
    addQueueItem: ownerActions.addQueueItem,
    importQueue: ownerActions.importQueue,
    nextItem: ownerActions.nextItem,
    changeQueueItem: ownerActions.changeQueueItem,
  };
}
