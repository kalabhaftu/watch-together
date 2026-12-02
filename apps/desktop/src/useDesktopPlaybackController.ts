import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type {
  PlaybackCommand,
  PlaybackCommandFields,
  PlaybackResponse,
  PlaybackSnapshot,
  QueueItem,
  QueueState,
} from './desktop-playback-contracts';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PlaybackActionResult = 'success' | 'failed' | 'ignored';

function readableError(error: unknown): string {
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The playback service could not be reached. Try again.';
}

function validMediaUrl(value: string): string | null {
  if (value.length > 2_048) return null;
  try {
    const url = new URL(value.trim());
    if (url.username || url.password || !url.hostname) return null;
    if (url.protocol === 'https:') return url.toString();
    if (import.meta.env.DEV && url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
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
    const lastPart = url.pathname.split('/').filter(Boolean).at(-1);
    if (lastPart) {
      const decoded = decodeURIComponent(lastPart).replace(/\.[a-z0-9]{1,8}$/i, '').replace(/[-_]+/g, ' ').replace(/[\u0000-\u001f\u007f]/g, '').trim();
      if (decoded) return Array.from(decoded).slice(0, 120).join('');
    }
    return url.hostname;
  } catch {
    return 'Shared media';
  }
}

export function useDesktopPlaybackController({ roomId, role }: { roomId: string; role: string }) {
  const playbackRef = useRef<PlaybackSnapshot | null>(null);
  const refreshInFlightRef = useRef(false);
  const serverOffsetMsRef = useRef(0);
  const pollCountRef = useRef(0);
  const [playback, setPlayback] = useState<PlaybackSnapshot | null>(null);
  const [queue, setQueue] = useState<QueueState | null>(null);
  const [sourceUrlInput, setSourceUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [syncState, setSyncState] = useState<'loading' | 'connected' | 'reconnecting'>('loading');
  const [refreshError, setRefreshError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [seekDraft, setSeekDraft] = useState<number | null>(null);
  const isOwner = role === 'owner';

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
    acceptPlayback(result, sentAt, receivedAt);
  }, [acceptPlayback, roomId]);

  const loadQueue = useCallback(async () => {
    const result = await invoke<QueueState>('desktop_get_queue', { roomId });
    if (!result || !Array.isArray(result.items) || result.items.length > 100 || !Number.isSafeInteger(result.revision)) {
      throw new Error('The queue service returned an unexpected response.');
    }
    setQueue(result);
  }, [roomId]);

  const refresh = useCallback(async (includeQueue = true, quiet = false) => {
    if (refreshInFlightRef.current) return;
    refreshInFlightRef.current = true;
    if (!quiet) setRefreshError('');
    try {
      await loadPlayback();
      if (includeQueue) await loadQueue();
      setSyncState('connected');
      setRefreshError('');
    } catch (error) {
      setSyncState('reconnecting');
      setRefreshError(readableError(error));
    } finally {
      refreshInFlightRef.current = false;
    }
  }, [loadPlayback, loadQueue]);

  useEffect(() => {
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
      void refresh(pollCountRef.current % 3 === 0, true);
    }, 5_000);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [refresh]);

  async function sendCommand(command: PlaybackCommand, fields: PlaybackCommandFields = {}): Promise<PlaybackActionResult> {
    if (!playback && command !== 'load') {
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
      void refresh(true, true);
      return 'failed';
    } finally {
      setBusy(false);
    }
  }

  function submitSourceForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const sourceUrl = validMediaUrl(sourceUrlInput);
    if (!sourceUrl) {
      setActionError('Use a valid HTTPS media URL. Local HTTP URLs work only in development.');
      return;
    }
    const title = titleInput.trim() || inferTitle(sourceUrl);
    setActionError('');
    void sendCommand('load', { source: { kind: 'url', url: sourceUrl }, title }).then((succeeded) => {
      if (succeeded === 'success') {
        setSourceUrlInput('');
        setTitleInput('');
      }
    });
  }

  function addQueueFromInput() {
    const sourceUrl = validMediaUrl(sourceUrlInput);
    if (!sourceUrl) {
      setActionError('Use a valid HTTPS media URL. Local HTTP URLs work only in development.');
      return;
    }
    const title = titleInput.trim() || inferTitle(sourceUrl);
    setActionError('');
    void addQueueItem(sourceUrl, title);
  }

  async function addQueueItem(sourceUrl: string, title: string) {
    if (!isOwner || busy) return;
    setBusy(true);
    setActionError('');
    try {
      const result = await invoke<{ item: QueueItem; revision: number }>('desktop_add_queue_item', { roomId, sourceUrl, title });
      if (!result.item || result.item.roomId.toLowerCase() !== roomId.toLowerCase() || !Number.isSafeInteger(result.revision)) {
        throw new Error('The queue service returned an unexpected response.');
      }
      setSourceUrlInput('');
      setTitleInput('');
      await loadQueue();
    } catch (error) {
      setActionError(readableError(error));
      void refresh(true, true);
    } finally {
      setBusy(false);
    }
  }

  async function removeQueueItem(itemId: string) {
    if (!isOwner || !queue || busy) return;
    setBusy(true);
    setActionError('');
    try {
      const next = await invoke<QueueState>('desktop_remove_queue_item', { roomId, itemId, expectedRevision: queue.revision });
      setQueue(next);
      await loadPlayback();
    } catch (error) {
      setActionError(readableError(error));
      void refresh(true, true);
    } finally {
      setBusy(false);
    }
  }

  async function playNext(): Promise<PlaybackActionResult> {
    if (!isOwner || !playback || !queue || busy) return 'ignored';
    const currentIndex = queue.items.findIndex((item) => item.id === playback.currentQueueItemId);
    if (!queue.items[currentIndex + 1]) return 'ignored';
    setBusy(true);
    setActionError('');
    try {
      const response = await invoke<PlaybackResponse>('desktop_next_queue_item', {
        roomId,
        expectedRevision: playback.revision,
      });
      acceptPlayback(response, Date.now(), Date.now());
      await loadQueue();
      return 'success';
    } catch (error) {
      setActionError(readableError(error));
      void refresh(true, true);
      return 'failed';
    } finally {
      setBusy(false);
    }
  }

  return {
    playback,
    queue,
    syncState,
    refreshError,
    actionError,
    busy,
    isOwner,
    sourceUrlInput,
    setSourceUrlInput,
    titleInput,
    setTitleInput,
    seekDraft,
    setSeekDraft,
    getPlaybackSnapshot,
    getServerOffsetMs,
    getExpectedPositionSeconds,
    refresh,
    sendCommand,
    submitSourceForm,
    addQueueFromInput,
    removeQueueItem,
    playNext,
  };
}
