import { invoke } from '@tauri-apps/api/core';
import { useDesktopRoomPlaybackPermissions } from './useDesktopRoomPlaybackPermissions';
import { useDesktopPlaybackCompletion } from './useDesktopPlaybackCompletion';
import { useDesktopRoomPlaybackEvents } from './use-desktop-room-playback-events';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomQueueImportRequest } from '../../../packages/contracts/room-queue-import';
import { shareDesktopLibraryMedia } from './desktop-room-media-share-client';
import type {
  PlaybackCommand,
  PlaybackCommandFields,
  PlaybackResponse,
  PlaybackSnapshot,
  QueueState,
} from './desktop-playback-contracts';
import {
  addDesktopPlaybackQueueItem,
  importDesktopPlaybackQueue,
  advanceDesktopPlaybackQueue,
  loadDesktopPlaybackQueue,
  moveDesktopPlaybackQueueItem,
  removeDesktopPlaybackQueueItem,
  type DesktopQueueMoveDirection,
} from './desktop-playback-queue-client';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PlaybackActionResult = 'success' | 'failed' | 'ignored';

function readableError(error: unknown): string {
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The playback service could not be reached. Try again.';
}

export function useDesktopPlaybackController({ roomId, role }: { roomId: string; role: string }) {
  const playbackRef = useRef<PlaybackSnapshot | null>(null);
  const refreshInFlightRef = useRef(false);
  const pendingRefreshRef = useRef(false);
  const pendingQueueRef = useRef(false);
  const currentRoomRef = useRef(roomId.toLowerCase());
  const loadedRoomRef = useRef(roomId.toLowerCase());
  const refreshRef = useRef<((includeQueue?: boolean, quiet?: boolean) => Promise<void>) | null>(null);
  currentRoomRef.current = roomId.toLowerCase();
  const serverOffsetMsRef = useRef(0);
  const pollCountRef = useRef(0);
  const [playback, setPlayback] = useState<PlaybackSnapshot | null>(null);
  const [queue, setQueue] = useState<QueueState | null>(null);
  const [syncState, setSyncState] = useState<'loading' | 'connected' | 'reconnecting'>('loading');
  const [refreshError, setRefreshError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [seekDraft, setSeekDraft] = useState<number | null>(null);
  const isOwner = role === 'owner';
  const permission = useDesktopRoomPlaybackPermissions(roomId);
  const canControlPlayback = isOwner || permission.permissions?.canControl === true;

  useEffect(() => {
    if (!canControlPlayback) setSeekDraft(null);
  }, [canControlPlayback]);

  const getPlaybackSnapshot = useCallback(() => playbackRef.current, []);
  const getServerOffsetMs = useCallback(() => serverOffsetMsRef.current, []);
  const getExpectedPositionSeconds = useCallback((nowMs = Date.now()) => {
    const current = playbackRef.current;
    if (!current) return null;
    if (!current.isPlaying) return current.positionMs / 1_000;
    const updatedAt = Date.parse(current.updatedAt);
    if (!Number.isFinite(updatedAt)) return current.positionMs / 1_000;
    const elapsed = Math.max(0, nowMs + serverOffsetMsRef.current - updatedAt) / 1_000;
    return current.positionMs / 1_000 + elapsed * current.playbackRate;
  }, []);

  const acceptPlayback = useCallback((result: PlaybackResponse, sentAt: number, receivedAt: number) => {
    if (result.playback && result.playback.roomId.toLowerCase() !== currentRoomRef.current) return;
    const serverTime = Date.parse(result.serverTime);
    if (!Number.isFinite(serverTime)) throw new Error('The playback service returned an invalid update.');
    serverOffsetMsRef.current = serverTime - (sentAt + receivedAt) / 2;
    const current = playbackRef.current;
    if (current && (!result.playback || result.playback.revision < current.revision)) return;
    const revisionChanged = current?.revision !== (result.playback?.revision ?? null);
    if (!result.playback) playbackRef.current = null;
    else playbackRef.current = result.playback;
    setPlayback(result.playback);
    if (revisionChanged) setSeekDraft(null);
  }, []);

  const loadPlayback = useCallback(async () => {
    const sentAt = Date.now();
    const result = await invoke<PlaybackResponse>('desktop_get_playback', { roomId });
    const receivedAt = Date.now();
    if (
      typeof result !== 'object' || result === null || typeof result.serverTime !== 'string' ||
      (result.playback !== null && (typeof result.playback !== 'object' || result.playback.roomId.toLowerCase() !== roomId.toLowerCase()))
    ) {
      throw new Error('The playback service returned an unexpected response.');
    }
    if (currentRoomRef.current === roomId.toLowerCase()) acceptPlayback(result, sentAt, receivedAt);
  }, [acceptPlayback, roomId]);

  const acceptQueue = useCallback((next: QueueState) => {
    setQueue((current) => !current || next.revision >= current.revision ? next : current);
  }, []);

  const loadQueue = useCallback(async () => {
    const next = await loadDesktopPlaybackQueue(roomId);
    if (currentRoomRef.current === roomId.toLowerCase()) acceptQueue(next);
  }, [acceptQueue, roomId]);

  const refresh = useCallback(async (includeQueue = true, quiet = false) => {
    if (refreshInFlightRef.current) {
      pendingRefreshRef.current = true;
      pendingQueueRef.current ||= includeQueue;
      return;
    }
    refreshInFlightRef.current = true;
    if (!quiet) setRefreshError('');
    try {
      await loadPlayback();
      if (includeQueue) await loadQueue();
      if (currentRoomRef.current === roomId.toLowerCase()) {
        setSyncState('connected');
        setRefreshError('');
      }
    } catch (error) {
      if (currentRoomRef.current === roomId.toLowerCase()) {
        setSyncState('reconnecting');
        setRefreshError(readableError(error));
      }
    } finally {
      refreshInFlightRef.current = false;
      if (pendingRefreshRef.current) {
        const includePendingQueue = pendingQueueRef.current;
        pendingRefreshRef.current = false;
        pendingQueueRef.current = false;
        queueMicrotask(() => { void refreshRef.current?.(includePendingQueue, true); });
      }
    }
  }, [loadPlayback, loadQueue, roomId]);
  refreshRef.current = refresh;

  const resyncFromEvents = useCallback(() => { void refreshRef.current?.(true, true); }, []);
  const eventStreamConnected = useDesktopRoomPlaybackEvents(roomId, resyncFromEvents);

  useEffect(() => {
    if (loadedRoomRef.current !== roomId.toLowerCase()) {
      loadedRoomRef.current = roomId.toLowerCase();
      playbackRef.current = null;
      setPlayback(null);
      setQueue(null);
      setSyncState('loading');
      setSeekDraft(null);
    }
    if (!UUID_PATTERN.test(roomId)) {
      setSyncState('reconnecting');
      setRefreshError('This room identifier is invalid.');
      return;
    }
    void refresh(true);
  }, [refresh, roomId]);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void refresh(true, true);
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      pollCountRef.current += 1;
      void refresh(eventStreamConnected || pollCountRef.current % 3 === 0, true);
    }, eventStreamConnected ? 30_000 : 5_000);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [eventStreamConnected, refresh]);

  async function sendCommand(command: PlaybackCommand, fields: PlaybackCommandFields = {}): Promise<PlaybackActionResult> {
    if (command === 'load' ? !isOwner : !canControlPlayback) return 'ignored';
    if (!playbackRef.current && command !== 'load') {
      setActionError('Load a source into the room before controlling playback.');
      return 'ignored';
    }
    if (busy) return 'ignored';
    setBusy(true);
    setActionError('');
    try {
      const sentAt = Date.now();
      const response = await invoke<PlaybackResponse>('desktop_control_playback', {
        roomId,
        requestId: crypto.randomUUID(),
        command,
        expectedRevision: playbackRef.current?.revision ?? 0,
        source: fields.source ?? null,
        title: fields.title ?? null,
        positionMs: fields.positionMs ?? null,
        playbackRate: fields.playbackRate ?? null,
        loopValue: fields.loopValue ?? null,
      });
      acceptPlayback(response, sentAt, Date.now());
      return 'success';
    } catch (error) {
      setActionError(readableError(error));
      void permission.refresh();
      void refresh(true, true);
      return 'failed';
    } finally {
      setBusy(false);
    }
  }

  function loadSource(sourceUrl: string, title: string): Promise<PlaybackActionResult> {
    setActionError('');
    return sendCommand('load', { source: { kind: 'url', url: sourceUrl }, title });
  }

  async function addQueueItem(sourceUrl: string, title: string): Promise<boolean> {
    if (!isOwner || busy) return false;
    setBusy(true);
    setActionError('');
    try {
      await addDesktopPlaybackQueueItem(roomId, sourceUrl, title);
      await loadQueue();
      return true;
    } catch (error) {
      setActionError(readableError(error));
      void refresh(true, true);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function shareLibraryMedia(assetId: string, accountId: string): Promise<boolean> {
    if (!isOwner || busy || !UUID_PATTERN.test(assetId) || !UUID_PATTERN.test(accountId)) return false;
    setBusy(true);
    setActionError('');
    try {
      await shareDesktopLibraryMedia(roomId, assetId, accountId);
    } catch (error) {
      setActionError(readableError(error));
      void refresh(true, true);
      return false;
    } finally {
      setBusy(false);
    }
    try {
      await loadQueue();
    } catch {
      setActionError('The video was added, but the queue could not be refreshed. Refresh before adding it again.');
      void refresh(true, true);
    }
    return true;
  }

  async function importQueueItems(request: RoomQueueImportRequest): Promise<boolean> {
    if (!isOwner || !queue || busy) return false;
    setBusy(true);
    setActionError('');
    try {
      acceptQueue(await importDesktopPlaybackQueue(roomId, request));
      return true;
    } catch (error) {
      try {
        await loadQueue();
        setActionError('Import was not confirmed. Review the refreshed queue before trying again. ' + readableError(error));
      } catch {
        setActionError('Import was not confirmed and the queue could not be refreshed. Refresh before trying again.');
      }
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function removeQueueItem(itemId: string) {
    if (!isOwner || !queue || busy) return;
    setBusy(true);
    setActionError('');
    try {
      const next = await removeDesktopPlaybackQueueItem(roomId, itemId, queue.revision);
      acceptQueue(next);
      await loadPlayback();
    } catch (error) {
      setActionError(readableError(error));
      void refresh(true, true);
    } finally {
      setBusy(false);
    }
  }

  async function moveQueueItem(itemId: string, direction: DesktopQueueMoveDirection) {
    if (!isOwner || !queue || busy || !UUID_PATTERN.test(itemId)) return;
    const index = queue.items.findIndex((item) => item.id === itemId);
    if (index < 0 || ((direction === 'up' || direction === 'first') && index === 0) ||
      ((direction === 'down' || direction === 'last') && index === queue.items.length - 1)) return;
    setBusy(true);
    setActionError('');
    try {
      acceptQueue(await moveDesktopPlaybackQueueItem(roomId, itemId, queue.revision, direction));
    } catch (error) {
      const conflict = typeof error === 'object' && error !== null && 'status' in error && error.status === 409;
      if (conflict) {
        try {
          await loadQueue();
          setActionError('The queue changed in the room. The latest order is shown; try again.');
        } catch {
          setActionError('The queue changed, and the latest order could not be loaded. Refresh before trying again.');
        }
      } else {
        setActionError(readableError(error));
        void refresh(true, true);
      }
    } finally {
      setBusy(false);
    }
  }

  async function playNext(itemId?: string): Promise<PlaybackActionResult> {
    if (!isOwner || !queue || busy) return 'ignored';
    if (itemId) {
      if (!UUID_PATTERN.test(itemId) || !queue.items.some((item) => item.id === itemId)) return 'ignored';
    } else {
      if (!playback) return 'ignored';
      const currentIndex = queue.items.findIndex((item) => item.id === playback.currentQueueItemId);
      if (!queue.items[currentIndex + 1]) return 'ignored';
    }
    setBusy(true);
    setActionError('');
    try {
      const response = await advanceDesktopPlaybackQueue(roomId, playback?.revision ?? 0, itemId);
      acceptPlayback(response, Date.now(), Date.now());
      await loadQueue();
      return 'success';
    } catch (error) {
      setActionError(readableError(error));
      void permission.refresh();
      void refresh(true, true);
      return 'failed';
    } finally {
      setBusy(false);
    }
  }

  const completePlayback = useDesktopPlaybackCompletion({
    roomId, isOwner, getPlaybackSnapshot, acceptPlayback, loadPlayback, loadQueue,
    pause: () => sendCommand('pause'), setError: setActionError,
  });

  return {
    playback,
    queue,
    syncState,
    refreshError,
    actionError,
    busy,
    isOwner,
    canControlPlayback,
    seekDraft,
    setSeekDraft,
    getPlaybackSnapshot,
    getServerOffsetMs,
    getExpectedPositionSeconds,
    refresh,
    sendCommand,
    completePlayback,
    loadSource,
    removeQueueItem,
    moveQueueItem,
    addQueueItem,
    shareLibraryMedia,
    importQueueItems,
    playNext,
  };
}
