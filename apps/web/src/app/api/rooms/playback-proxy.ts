import { dateField, ID_PATTERN, isRecord, safeMediaUrl, stringField, titleField } from './room-proxy-utils';

export type PlaybackSnapshot = {
  roomId: string;
  revision: number;
  sourceUrl: string | null;
  title: string | null;
  positionMs: number;
  isPlaying: boolean;
  playbackRate: number;
  loop: boolean;
  currentQueueItemId: string | null;
  updatedAt: string;
};

export type QueueItem = {
  id: string;
  roomId: string;
  sourceUrl: string;
  title: string;
  position: number;
  addedAt: string;
  addedByUserId: string;
};

function playbackSnapshot(value: unknown, expectedRoomId: string): PlaybackSnapshot | null {
  if (!isRecord(value)) return null;
  const roomId = stringField(value, 'roomId', 36);
  const revision = value.revision;
  const sourceUrl = value.sourceUrl === null ? null : safeMediaUrl(value.sourceUrl);
  const title = value.title === null ? null : titleField(value.title);
  const positionMs = value.positionMs;
  const isPlaying = value.isPlaying;
  const playbackRate = value.playbackRate;
  const loop = value.loop;
  const currentQueueItemId = value.currentQueueItemId;
  const updatedAt = dateField(value, 'updatedAt');

  if (
    !roomId || !ID_PATTERN.test(roomId) || roomId !== expectedRoomId ||
    typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0 ||
    (value.sourceUrl !== null && sourceUrl === null) ||
    (value.title !== null && !title) ||
    typeof positionMs !== 'number' || !Number.isSafeInteger(positionMs) || positionMs < 0 || positionMs > 7 * 24 * 60 * 60 * 1_000 ||
    typeof isPlaying !== 'boolean' ||
    typeof playbackRate !== 'number' || !Number.isFinite(playbackRate) || playbackRate < 0.25 || playbackRate > 2 ||
    typeof loop !== 'boolean' ||
    (currentQueueItemId !== null && (typeof currentQueueItemId !== 'string' || !ID_PATTERN.test(currentQueueItemId))) ||
    !updatedAt
  ) {
    return null;
  }
  return {
    roomId,
    revision,
    sourceUrl,
    title,
    positionMs,
    isPlaying,
    playbackRate,
    loop,
    currentQueueItemId,
    updatedAt,
  };
}

export function playbackResponse(value: unknown, expectedRoomId: string) {
  if (!isRecord(value)) return null;
  const serverTime = dateField(value, 'serverTime');
  const playback = value.playback === null ? null : playbackSnapshot(value.playback, expectedRoomId);
  if (!serverTime || (value.playback !== null && !playback)) return null;
  return { playback, serverTime };
}

export function queueItem(value: unknown, expectedRoomId: string): QueueItem | null {
  if (!isRecord(value)) return null;
  const id = stringField(value, 'id', 36);
  const roomId = stringField(value, 'roomId', 36);
  const sourceUrl = safeMediaUrl(value.sourceUrl);
  const title = titleField(value.title);
  const position = value.position;
  const addedAt = dateField(value, 'addedAt');
  const addedByUserId = stringField(value, 'addedByUserId', 36);
  if (
    !id || !ID_PATTERN.test(id) || !roomId || roomId !== expectedRoomId || !ID_PATTERN.test(roomId) ||
    !sourceUrl || !title || typeof position !== 'number' || !Number.isSafeInteger(position) || position < 0 ||
    !addedAt || !addedByUserId || !ID_PATTERN.test(addedByUserId)
  ) {
    return null;
  }
  return { id, roomId, sourceUrl, title, position, addedAt, addedByUserId };
}

export function queueResponse(value: unknown, expectedRoomId: string) {
  if (!isRecord(value) || !Array.isArray(value.items) || value.items.length > 100) return null;
  const revision = value.revision;
  const currentQueueItemId = value.currentQueueItemId;
  if (
    typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0 ||
    (currentQueueItemId !== null && (typeof currentQueueItemId !== 'string' || !ID_PATTERN.test(currentQueueItemId)))
  ) {
    return null;
  }
  const items = value.items.map((item) => queueItem(item, expectedRoomId));
  return items.every((item): item is QueueItem => item !== null)
    ? { items, revision, currentQueueItemId }
    : null;
}
