import {
  readQueueItemResponse,
  roomRequest,
  RoomRequestError,
  type QueueItem,
} from '../../rooms-client';

export type RoomWatchlistItem = {
  id: string;
  roomId: string;
  sourceUrl: string;
  title: string;
  addedByUserId: string;
  addedAt: string;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isDateString(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));
}

function isPlainTitle(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value === value.trim() &&
    Array.from(value).length <= 120 && new TextEncoder().encode(value).byteLength <= 480 &&
    !/[\u0000-\u001f\u007f-\u009f]/u.test(value);
}

export function isSafeWatchlistUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2_048 || /[\u0000-\u001f\u007f-\u009f]/u.test(value)) return false;
  try {
    const url = new URL(value);
    if (!url.hostname || url.username || url.password) return false;
    if (url.protocol === 'https:') return true;
    return process.env.NODE_ENV === 'development' && url.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  } catch {
    return false;
  }
}

function readWatchlistItem(value: unknown, expectedRoomId: string): RoomWatchlistItem | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'roomId', 'sourceUrl', 'title', 'addedByUserId', 'addedAt'])) return null;
  const { id, roomId, sourceUrl, title, addedByUserId, addedAt } = value;
  if (
    typeof id !== 'string' || !UUID_PATTERN.test(id) ||
    typeof roomId !== 'string' || !UUID_PATTERN.test(roomId) || roomId.toLowerCase() !== expectedRoomId.toLowerCase() ||
    !isSafeWatchlistUrl(sourceUrl) || !isPlainTitle(title) ||
    typeof addedByUserId !== 'string' || !UUID_PATTERN.test(addedByUserId) ||
    !isDateString(addedAt)
  ) return null;
  return { id, roomId, sourceUrl, title, addedByUserId, addedAt };
}

export function readRoomWatchlist(value: unknown, roomId: string): RoomWatchlistItem[] | null {
  if (!isRecord(value) || !hasExactKeys(value, ['items']) || !Array.isArray(value.items) || value.items.length > 100) return null;
  const items = value.items.map((item) => readWatchlistItem(item, roomId));
  return items.every((item): item is RoomWatchlistItem => item !== null) ? items : null;
}

export function readCreatedWatchlistItem(value: unknown, roomId: string): RoomWatchlistItem | null {
  if (!isRecord(value) || !hasExactKeys(value, ['item'])) return null;
  return readWatchlistItem(value.item, roomId);
}

export function readRemovedWatchlistItem(value: unknown): boolean {
  return isRecord(value) && hasExactKeys(value, ['removed']) && value.removed === true;
}

function watchlistPath(roomId: string): string {
  return `/api/rooms/${encodeURIComponent(roomId)}/watchlist`;
}

export async function loadRoomWatchlist(roomId: string): Promise<RoomWatchlistItem[]> {
  const result = await roomRequest(watchlistPath(roomId), 'GET');
  const items = readRoomWatchlist(result, roomId);
  if (!items) throw new RoomRequestError('The room watchlist returned an unexpected response.', 502);
  return items;
}

export async function addRoomWatchlistItem(roomId: string, sourceUrl: string, title?: string): Promise<RoomWatchlistItem> {
  const result = await roomRequest(watchlistPath(roomId), 'POST', {
    sourceUrl,
    ...(title ? { title } : {}),
  });
  const item = readCreatedWatchlistItem(result, roomId);
  if (!item) throw new RoomRequestError('The room watchlist returned an unexpected response.', 502);
  return item;
}

export async function removeRoomWatchlistItem(roomId: string, itemId: string): Promise<void> {
  const result = await roomRequest(`${watchlistPath(roomId)}/${encodeURIComponent(itemId)}`, 'DELETE');
  if (!readRemovedWatchlistItem(result)) throw new RoomRequestError('The room watchlist returned an unexpected response.', 502);
}

export async function addWatchlistItemToQueue(roomId: string, item: RoomWatchlistItem): Promise<QueueItem> {
  const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/queue`, 'POST', {
    sourceUrl: item.sourceUrl,
    title: item.title,
  });
  const added = readQueueItemResponse(result, roomId);
  if (!added) throw new RoomRequestError('The playback queue returned an unexpected response.', 502);
  return added.item;
}
