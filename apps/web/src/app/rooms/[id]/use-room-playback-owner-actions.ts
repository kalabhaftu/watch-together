'use client';

import { useCallback, useState } from 'react';
import {
  readPlaybackResponse,
  readQueueItemResponse,
  readRoomQueue,
  type PlaybackResponse,
  type PlaybackSnapshot,
  type PlaybackSource,
  type RoomQueue,
} from '../../playback-contracts';
import { roomRequest, RoomRequestError } from '../../room-request';
import { requestPlaybackCommand } from '../../room-playback-request';
import { importRoomQueue } from '../room-queue-client';
import type { RoomQueueImportRequest } from '../../../../../../packages/contracts/room-queue-import';
import type { RoomQueueMoveDirection } from '../../../../../../packages/contracts/room-queue-move';
import { youtubeVideoIdFromUrl } from '../../../../../../packages/contracts/youtube-playback';
import { readMagnetSource } from '../../../../../../packages/contracts/magnet-source';

type Command =
  | { command: 'load'; source: PlaybackSource; title: string }
  | { command: 'play' | 'pause' }
  | { command: 'seek'; positionMs: number }
  | { command: 'rate'; playbackRate: number }
  | { command: 'loop'; loop: boolean };

type RoomPlaybackOwnerActionsOptions = {
  roomId: string;
  isOwner: boolean;
  canControlPlayback: boolean;
  refreshPermissions(): Promise<void>;
  getPlaybackSnapshot(): PlaybackSnapshot | null;
  getQueueSnapshot(): RoomQueue | null;
  selectedItemId: string;
  setSelectedItemId(value: string): void;
  setRateInput(value: string): void;
  acceptPlayback(result: PlaybackResponse): void;
  acceptQueue(next: RoomQueue): void;
  loadPlayback(): Promise<void>;
  loadQueue(): Promise<void>;
  setMessage(value: string): void;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function mediaUrl(value: string): string | null {
  const magnet = readMagnetSource(value);
  if (magnet) return magnet;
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

export function inferTitle(sourceUrl: string): string {
  if (readMagnetSource(sourceUrl)) return 'Torrent video';
  const videoId = youtubeVideoIdFromUrl(sourceUrl);
  if (videoId) return `YouTube ${videoId}`;
  try {
    const url = new URL(sourceUrl);
    const tail = url.pathname.split('/').filter(Boolean).at(-1);
    if (tail) {
      const decoded = decodeURIComponent(tail)
        .replace(/\.[a-z0-9]{1,8}$/i, '')
        .trim();
      if (decoded) return decoded.slice(0, 120);
    }
    return url.hostname;
  } catch {
    return 'Media';
  }
}

function messageFor(error: unknown, fallback: string): string {
  return error instanceof RoomRequestError ? error.message : fallback;
}

export function useRoomPlaybackOwnerActions({
  roomId,
  isOwner,
  canControlPlayback,
  refreshPermissions,
  getPlaybackSnapshot,
  getQueueSnapshot,
  selectedItemId,
  setSelectedItemId,
  setRateInput,
  acceptPlayback,
  acceptQueue,
  loadPlayback,
  loadQueue,
  setMessage,
}: RoomPlaybackOwnerActionsOptions) {
  const [busy, setBusy] = useState(false);
  const [sourceUrlInput, setSourceUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');

  const runCommand = useCallback(
    async (command: Command) => {
      const currentSourceCommand = ['play', 'pause', 'seek', 'rate', 'loop'].includes(command.command);
      if (busy || (!isOwner && (!canControlPlayback || !currentSourceCommand))) return false;
      setBusy(true);
      setMessage('');
      const expectedRevision = getPlaybackSnapshot()?.revision ?? 0;
      try {
        const result = await requestPlaybackCommand(`/api/rooms/${encodeURIComponent(roomId)}/playback/command`, {
          expectedRevision,
          ...command,
        });
        const parsed = readPlaybackResponse(result, roomId);
        if (!parsed) throw new RoomRequestError('The playback service returned an unexpected response.', 502);
        acceptPlayback(parsed);
        return true;
      } catch (error) {
        if (error instanceof RoomRequestError && [401, 403, 404].includes(error.status)) {
          await refreshPermissions();
        }
        if (error instanceof RoomRequestError && error.status === 409) {
          await Promise.allSettled([loadPlayback(), loadQueue()]);
          setMessage('Playback changed in the room. The latest state is shown; try your action again.');
        } else {
          setMessage(messageFor(error, 'Playback command could not be sent.'));
        }
        setRateInput(String(getPlaybackSnapshot()?.playbackRate ?? 1));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [acceptPlayback, busy, canControlPlayback, getPlaybackSnapshot, isOwner, loadPlayback, loadQueue, refreshPermissions, roomId, setMessage, setRateInput],
  );

  const loadLink = useCallback(async () => {
    const url = mediaUrl(sourceUrlInput.trim());
    if (!url) {
      setMessage('Use an HTTPS video, embed, or YouTube link.');
      return null;
    }
    const source = { kind: 'url' as const, url };
    const loaded = await runCommand({ command: 'load', source, title: titleInput.trim() || inferTitle(url) });
    const snapshot = getPlaybackSnapshot();
    if (!loaded || snapshot?.source.kind !== 'url' || snapshot.source.url !== url) return null;
    setSourceUrlInput('');
    setTitleInput('');
    return snapshot;
  }, [getPlaybackSnapshot, runCommand, setMessage, sourceUrlInput, titleInput]);

  const addQueueItem = useCallback(
    async (selection?: { url: string; title: string }) => {
      if (!isOwner || busy) return;
      const sourceUrl = mediaUrl((selection?.url ?? sourceUrlInput).trim());
      if (!sourceUrl) {
        setMessage('Use an HTTPS video, embed, or YouTube link. HTTP is allowed only for localhost during development.');
        return;
      }
      const title = selection?.title.trim() || titleInput.trim() || inferTitle(sourceUrl);
      setBusy(true);
      setMessage('');
      try {
        const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/queue`, 'POST', {
          sourceUrl,
          title,
        });
        const created = readQueueItemResponse(result, roomId);
        if (!created) throw new RoomRequestError('The queue service returned an unexpected response.', 502);
        setSourceUrlInput('');
        setTitleInput('');
        setSelectedItemId(created.item.id);
        await loadQueue();
        return created.item;
      } catch (error) {
        setMessage(messageFor(error, 'Could not add this URL to the queue.'));
      } finally {
        setBusy(false);
      }
    },
    [busy, isOwner, loadQueue, roomId, setMessage, setSelectedItemId, sourceUrlInput, titleInput],
  );

  const importQueue = useCallback(async (request: RoomQueueImportRequest) => {
    if (!isOwner || busy) throw new RoomRequestError('The queue is busy or unavailable.', 409);
    setBusy(true);
    setMessage('');
    try {
      const queue = await importRoomQueue(roomId, request);
      acceptQueue(queue);
    } catch (error) {
      // A timeout or malformed response can occur after the server commits.
      // Refresh before presenting a retry to the owner.
      if (!(error instanceof RoomRequestError) || error.status === 0 || error.status === 409 || error.status >= 500) {
        await Promise.allSettled([loadQueue()]);
      }
      throw error;
    } finally {
      setBusy(false);
    }
  }, [acceptQueue, busy, isOwner, loadQueue, roomId, setMessage]);

  const nextItem = useCallback(
    async (itemId?: string) => {
      if (!isOwner || busy) return;
      setBusy(true);
      setMessage('');
      try {
        const result = await requestPlaybackCommand(`/api/rooms/${encodeURIComponent(roomId)}/queue/next`, {
          expectedRevision: getPlaybackSnapshot()?.revision ?? 0,
          ...(itemId ? { itemId } : {}),
        });
        const parsed = readPlaybackResponse(result, roomId);
        if (!parsed) throw new RoomRequestError('The playback service returned an unexpected response.', 502);
        acceptPlayback(parsed);
        await loadQueue();
        return parsed.playback;
      } catch (error) {
        if (error instanceof RoomRequestError && error.status === 409) {
          await Promise.allSettled([loadPlayback(), loadQueue()]);
          setMessage(error.message);
        } else {
          if (error instanceof RoomRequestError && error.status === 404) await loadQueue();
          setMessage(messageFor(error, 'Could not load a video from the queue.'));
        }
      } finally {
        setBusy(false);
      }
    },
    [acceptPlayback, busy, getPlaybackSnapshot, isOwner, loadPlayback, loadQueue, roomId, setMessage],
  );

  const changeQueueItem = useCallback(
    async (itemId: string, action: 'remove' | 'move', direction?: RoomQueueMoveDirection) => {
      if (!isOwner || busy || !UUID_PATTERN.test(itemId)) return;
      setBusy(true);
      setMessage('');
      try {
        const expectedRevision = getQueueSnapshot()?.revision ?? 0;
        const body: Record<string, string | number | boolean> =
          action === 'move' && direction ? { expectedRevision, direction } : { expectedRevision };
        const result = await roomRequest(
          `/api/rooms/${encodeURIComponent(roomId)}/queue/${encodeURIComponent(itemId)}/${action}`,
          'POST',
          body,
        );
        const parsed = readRoomQueue(result, roomId);
        if (!parsed) throw new RoomRequestError('The queue service returned an unexpected response.', 502);
        acceptQueue(parsed);
        if (selectedItemId === itemId && !parsed.items.some((item) => item.id === itemId)) {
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
    },
    [acceptQueue, busy, getQueueSnapshot, isOwner, loadQueue, roomId, selectedItemId, setMessage, setSelectedItemId],
  );

  return {
    busy,
    sourceUrlInput,
    setSourceUrlInput,
    titleInput,
    setTitleInput,
    runCommand,
    loadLink,
    addQueueItem,
    importQueue,
    nextItem,
    changeQueueItem,
  };
}
