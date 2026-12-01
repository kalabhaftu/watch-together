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

export type PlaybackResponse = { playback: PlaybackSnapshot | null; serverTime: string };

export type QueueItem = {
  id: string;
  roomId: string;
  sourceUrl: string;
  title: string;
  position: number;
  addedAt: string;
  addedByUserId: string;
};

export type RoomQueue = {
  items: QueueItem[];
  revision: number;
  currentQueueItemId: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isString(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLength;
}

function isTitle(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 &&
    Array.from(value).length <= 120 && new TextEncoder().encode(value).byteLength <= 480;
}

function isDateString(value: unknown): value is string {
  return isString(value, 40) && Number.isFinite(Date.parse(value));
}

function isAllowedMediaUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2_048) return false;
  try {
    const url = new URL(value);
    if (url.username || url.password) return false;
    if (url.protocol === 'https:' && url.hostname) return true;
    const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
    return process.env.NODE_ENV === 'development' && url.protocol === 'http:' && localHosts.has(url.hostname);
  } catch {
    return false;
  }
}

export function readPlaybackResponse(value: unknown, expectedRoomId: string): PlaybackResponse | null {
  if (!isRecord(value) || !isDateString(value.serverTime)) return null;
  if (value.playback === null) return { playback: null, serverTime: value.serverTime };
  if (!isRecord(value.playback)) return null;
  const snapshot = value.playback;
  const roomId = snapshot.roomId;
  const revision = snapshot.revision;
  const sourceUrl = snapshot.sourceUrl;
  const title = snapshot.title;
  const positionMs = snapshot.positionMs;
  const isPlaying = snapshot.isPlaying;
  const playbackRate = snapshot.playbackRate;
  const loop = snapshot.loop;
  const currentQueueItemId = snapshot.currentQueueItemId;
  const updatedAt = snapshot.updatedAt;
  if (
    typeof roomId !== 'string' || !UUID_PATTERN.test(roomId) || roomId !== expectedRoomId ||
    typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0 ||
    (sourceUrl !== null && !isAllowedMediaUrl(sourceUrl)) ||
    (title !== null && !isTitle(title)) ||
    typeof positionMs !== 'number' || !Number.isSafeInteger(positionMs) || positionMs < 0 || positionMs > 7 * 24 * 60 * 60 * 1_000 ||
    typeof isPlaying !== 'boolean' ||
    typeof playbackRate !== 'number' || !Number.isFinite(playbackRate) || playbackRate < 0.25 || playbackRate > 2 ||
    typeof loop !== 'boolean' ||
    (currentQueueItemId !== null && (typeof currentQueueItemId !== 'string' || !UUID_PATTERN.test(currentQueueItemId))) ||
    !isDateString(updatedAt)
  ) {
    return null;
  }
  return {
    playback: { roomId, revision, sourceUrl, title, positionMs, isPlaying, playbackRate, loop, currentQueueItemId, updatedAt },
    serverTime: value.serverTime,
  };
}

function readQueueItem(value: unknown, expectedRoomId: string): QueueItem | null {
  if (!isRecord(value)) return null;
  const id = value.id;
  const roomId = value.roomId;
  const sourceUrl = value.sourceUrl;
  const title = value.title;
  const position = value.position;
  const addedAt = value.addedAt;
  const addedByUserId = value.addedByUserId;
  if (
    typeof id !== 'string' || !UUID_PATTERN.test(id) ||
    typeof roomId !== 'string' || roomId !== expectedRoomId || !UUID_PATTERN.test(roomId) ||
    !isAllowedMediaUrl(sourceUrl) || !isTitle(title) ||
    typeof position !== 'number' || !Number.isSafeInteger(position) || position < 0 ||
    !isDateString(addedAt) ||
    typeof addedByUserId !== 'string' || !UUID_PATTERN.test(addedByUserId)
  ) {
    return null;
  }
  return { id, roomId, sourceUrl, title, position, addedAt, addedByUserId };
}

export function readRoomQueue(value: unknown, expectedRoomId: string): RoomQueue | null {
  if (!isRecord(value) || !Array.isArray(value.items) || value.items.length > 100) return null;
  const revision = value.revision;
  const currentQueueItemId = value.currentQueueItemId;
  if (
    typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0 ||
    (currentQueueItemId !== null && (typeof currentQueueItemId !== 'string' || !UUID_PATTERN.test(currentQueueItemId)))
  ) {
    return null;
  }
  const items = value.items.map((item) => readQueueItem(item, expectedRoomId));
  return items.every((item): item is QueueItem => item !== null)
    ? { items, revision, currentQueueItemId }
    : null;
}

export function readQueueItemResponse(value: unknown, expectedRoomId: string): { item: QueueItem; revision: number } | null {
  if (!isRecord(value)) return null;
  const item = readQueueItem(value.item, expectedRoomId);
  const revision = value.revision;
  if (!item || typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0) return null;
  return { item, revision };
}
