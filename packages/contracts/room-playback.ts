import { readRoomHlsMasterPath } from './room-hls-relay.js';

import { readMagnetSource } from './magnet-source.js';

export const PLAYBACK_LOCAL_FILE_FINGERPRINT_ALGORITHM = 'sha-256-sampled-v1' as const;

export type PlaybackSource =
  | { kind: 'url'; url: string }
  | {
      kind: 'local-file';
      fingerprint: { algorithm: typeof PLAYBACK_LOCAL_FILE_FINGERPRINT_ALGORITHM; digestHex: string };
      fileName?: string;
    };

export type PlaybackSnapshot = {
  roomId: string;
  revision: number;
  streamSessionId: string | null;
  source: PlaybackSource;
  title: string;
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

export type RoomQueue = { items: QueueItem[]; revision: number; currentQueueItemId: string | null };

export type PlaybackCommand =
  | { expectedRevision: number; command: 'load'; source: PlaybackSource; title: string }
  | { expectedRevision: number; command: 'play' }
  | { expectedRevision: number; command: 'pause' }
  | { expectedRevision: number; command: 'seek'; positionMs: number }
  | { expectedRevision: number; command: 'rate'; playbackRate: number }
  | { expectedRevision: number; command: 'loop'; loop: boolean };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FINGERPRINT_PATTERN = /^[0-9a-f]{64}$/;
const LOCAL_FILE_QUEUE_REFERENCE_PATTERN = /^watch-local-file:\/\/sha-256-sampled-v1\/([0-9a-f]{64})$/;
const LOCAL_MEDIA_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export function localFileQueueReference(
  fingerprint: { algorithm: string; digestHex: string },
): string | null {
  if (
    fingerprint.algorithm !== PLAYBACK_LOCAL_FILE_FINGERPRINT_ALGORITHM ||
    !FINGERPRINT_PATTERN.test(fingerprint.digestHex)
  ) return null;
  return `watch-local-file://${PLAYBACK_LOCAL_FILE_FINGERPRINT_ALGORITHM}/${fingerprint.digestHex}`;
}

export function readLocalFileQueueReference(
  value: unknown,
): { algorithm: typeof PLAYBACK_LOCAL_FILE_FINGERPRINT_ALGORITHM; digestHex: string } | null {
  if (typeof value !== 'string') return null;
  const match = LOCAL_FILE_QUEUE_REFERENCE_PATTERN.exec(value);
  if (!match) return null;
  return { algorithm: PLAYBACK_LOCAL_FILE_FINGERPRINT_ALGORITHM, digestHex: match[1]! };
}

export function isPlaybackStreamSessionId(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isString(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLength;
}

function isTitle(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 &&
    Array.from(value).length <= 120 && new TextEncoder().encode(value).byteLength <= 480;
}

export function readLocalFileName(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 && Array.from(value).length <= 255 &&
    !/[\\/\u0000-\u001f\u007f]/u.test(value) && value !== '.' && value !== '..' ? value : null;
}

function isDateString(value: unknown): value is string {
  return isString(value, 40) && Number.isFinite(Date.parse(value));
}

function isAllowedMediaUrl(value: unknown, allowInsecureLocalhost: boolean): value is string {
  if (typeof value !== 'string' || value.length > 2_048) return false;
  if (readRoomHlsMasterPath(value)) return true;
  try {
    const url = new URL(value);
    if (url.username || url.password) return false;
    if (url.protocol === 'https:' && url.hostname) return true;
    return allowInsecureLocalhost && url.protocol === 'http:' && LOCAL_MEDIA_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

export function readPlaybackSource(value: unknown, allowInsecureLocalhost = false): PlaybackSource | null {
  if (!isRecord(value) || typeof value.kind !== 'string') return null;
  if (value.kind === 'url' && hasExactKeys(value, ['kind', 'url'])) {
    const magnet = readMagnetSource(value.url);
    if (magnet) return { kind: 'url', url: magnet };
  }
  if (value.kind === 'url' && hasExactKeys(value, ['kind', 'url']) && isAllowedMediaUrl(value.url, allowInsecureLocalhost)) {
    return { kind: 'url', url: value.url };
  }
  if (value.kind !== 'local-file' || !hasExactKeys(value, Object.hasOwn(value, 'fileName') ? ['kind', 'fingerprint', 'fileName'] : ['kind', 'fingerprint']) || !isRecord(value.fingerprint)) return null;
  const fileName = Object.hasOwn(value, 'fileName') ? readLocalFileName(value.fileName) : null;
  if (Object.hasOwn(value, 'fileName') && !fileName) return null;
  if (
    !hasExactKeys(value.fingerprint, ['algorithm', 'digestHex']) ||
    value.fingerprint.algorithm !== PLAYBACK_LOCAL_FILE_FINGERPRINT_ALGORITHM ||
    typeof value.fingerprint.digestHex !== 'string' || !FINGERPRINT_PATTERN.test(value.fingerprint.digestHex)
  ) return null;
  return {
    kind: 'local-file',
    fingerprint: { algorithm: PLAYBACK_LOCAL_FILE_FINGERPRINT_ALGORITHM, digestHex: value.fingerprint.digestHex },
    ...(fileName ? { fileName } : {}),
  };
}

export function playbackSourceKey(source: PlaybackSource): string {
  return source.kind === 'url'
    ? `url:${source.url}`
    : `local-file:${source.fingerprint.algorithm}:${source.fingerprint.digestHex}`;
}

export function readPlaybackResponse(
  value: unknown,
  expectedRoomId: string,
  allowInsecureLocalhost = false,
): PlaybackResponse | null {
  if (!isRecord(value) || !isDateString(value.serverTime)) return null;
  if (value.playback === null) return { playback: null, serverTime: value.serverTime };
  if (!isRecord(value.playback)) return null;
  const snapshot = value.playback;
  const source = readPlaybackSource(snapshot.source, allowInsecureLocalhost);
  const title = snapshot.title;
  const streamSessionId = snapshot.streamSessionId;
  const currentQueueItemId = snapshot.currentQueueItemId;
  if (
    typeof snapshot.roomId !== 'string' || !UUID_PATTERN.test(snapshot.roomId) || snapshot.roomId !== expectedRoomId ||
    typeof snapshot.revision !== 'number' || !Number.isSafeInteger(snapshot.revision) || snapshot.revision < 0 ||
    (streamSessionId !== null && !isPlaybackStreamSessionId(streamSessionId)) ||
    !source || !isTitle(title) ||
    typeof snapshot.positionMs !== 'number' || !Number.isSafeInteger(snapshot.positionMs) || snapshot.positionMs < 0 || snapshot.positionMs > 7 * 24 * 60 * 60 * 1_000 ||
    typeof snapshot.isPlaying !== 'boolean' ||
    typeof snapshot.playbackRate !== 'number' || !Number.isFinite(snapshot.playbackRate) || snapshot.playbackRate < 0.25 || snapshot.playbackRate > 2 ||
    typeof snapshot.loop !== 'boolean' ||
    (currentQueueItemId !== null && (typeof currentQueueItemId !== 'string' || !UUID_PATTERN.test(currentQueueItemId))) ||
    !isDateString(snapshot.updatedAt)
  ) return null;
  return {
    playback: {
      roomId: snapshot.roomId,
      revision: snapshot.revision,
      streamSessionId,
      source,
      title,
      positionMs: snapshot.positionMs,
      isPlaying: snapshot.isPlaying,
      playbackRate: snapshot.playbackRate,
      loop: snapshot.loop,
      currentQueueItemId,
      updatedAt: snapshot.updatedAt,
    },
    serverTime: value.serverTime,
  };
}

function readQueueItem(value: unknown, expectedRoomId: string, allowInsecureLocalhost: boolean): QueueItem | null {
  if (!isRecord(value)) return null;
  const { id, roomId, sourceUrl, title, position, addedAt, addedByUserId } = value;
  const isLocalFile = readLocalFileQueueReference(sourceUrl) !== null;
  if (typeof sourceUrl !== 'string' || (!isLocalFile && !isAllowedMediaUrl(sourceUrl, allowInsecureLocalhost))) return null;
  if (
    typeof id !== 'string' || !UUID_PATTERN.test(id) ||
    typeof roomId !== 'string' || roomId !== expectedRoomId || !UUID_PATTERN.test(roomId) ||
    !isTitle(title) ||
    typeof position !== 'number' || !Number.isSafeInteger(position) || position < 0 ||
    !isDateString(addedAt) || typeof addedByUserId !== 'string' || !UUID_PATTERN.test(addedByUserId)
  ) return null;
  return { id, roomId, sourceUrl, title, position, addedAt, addedByUserId };
}

export function readRoomQueue(value: unknown, expectedRoomId: string, allowInsecureLocalhost = false): RoomQueue | null {
  if (!isRecord(value) || !Array.isArray(value.items) || value.items.length > 100) return null;
  const { revision, currentQueueItemId } = value;
  if (
    typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0 ||
    (currentQueueItemId !== null && (typeof currentQueueItemId !== 'string' || !UUID_PATTERN.test(currentQueueItemId)))
  ) return null;
  const items = value.items.map((item) => readQueueItem(item, expectedRoomId, allowInsecureLocalhost));
  return items.every((item): item is QueueItem => item !== null) ? { items, revision, currentQueueItemId } : null;
}

export function readQueueItemResponse(
  value: unknown,
  expectedRoomId: string,
  allowInsecureLocalhost = false,
): { item: QueueItem; revision: number } | null {
  if (!isRecord(value)) return null;
  const item = readQueueItem(value.item, expectedRoomId, allowInsecureLocalhost);
  const revision = value.revision;
  if (!item || typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0) return null;
  return { item, revision };
}

export function readQueuePlaybackInput(value: unknown): { expectedRevision: number; itemId?: string } | null {
  if (!isRecord(value)) return null;
  const { expectedRevision, itemId } = value;
  if (typeof expectedRevision !== 'number' || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
    return null;
  }
  if (itemId !== undefined && (typeof itemId !== 'string' || !UUID_PATTERN.test(itemId))) return null;
  return itemId === undefined ? { expectedRevision } : { expectedRevision, itemId };
}
