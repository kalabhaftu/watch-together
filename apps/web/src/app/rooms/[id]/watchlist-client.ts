import { readRoomWatchlistTitleUpdate } from '../../../../../../packages/contracts/room-watchlist-title';
import { type QueueItem } from '../../playback-contracts';
import { addLinkToRoomQueue } from '../room-queue-client';
import { roomRequest, RoomRequestError } from '../../room-request';
import { isPlainMediaTitle, normalizeMediaUrl } from '../../media-source';
import { revalidateWatchlist, type WatchlistRevalidationCache } from '../../watchlist-conditional';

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

export function isSafeWatchlistUrl(value: unknown): value is string {
  return normalizeMediaUrl(value) !== null;
}

function readWatchlistItem(value: unknown, expectedRoomId: string): RoomWatchlistItem | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'roomId', 'sourceUrl', 'title', 'addedByUserId', 'addedAt']))
    return null;
  const { id, roomId, sourceUrl, title, addedByUserId, addedAt } = value;
  if (
    typeof id !== 'string' ||
    !UUID_PATTERN.test(id) ||
    typeof roomId !== 'string' ||
    !UUID_PATTERN.test(roomId) ||
    roomId.toLowerCase() !== expectedRoomId.toLowerCase() ||
    !isSafeWatchlistUrl(sourceUrl) ||
    !isPlainMediaTitle(title) ||
    typeof addedByUserId !== 'string' ||
    !UUID_PATTERN.test(addedByUserId) ||
    !isDateString(addedAt)
  )
    return null;
  return { id, roomId, sourceUrl, title, addedByUserId, addedAt };
}

export function readRoomWatchlist(value: unknown, roomId: string): RoomWatchlistItem[] | null {
  if (!isRecord(value) || !hasExactKeys(value, ['items']) || !Array.isArray(value.items) || value.items.length > 100)
    return null;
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

export async function loadRoomWatchlist(roomId: string, cache?: WatchlistRevalidationCache<RoomWatchlistItem>): Promise<RoomWatchlistItem[]> {
  return revalidateWatchlist(watchlistPath(roomId), cache, (value) => readRoomWatchlist(value, roomId),
    (message, status) => new RoomRequestError(message, status));
}

export async function addRoomWatchlistItem(
  roomId: string,
  sourceUrl: string,
  title?: string,
): Promise<RoomWatchlistItem> {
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
  if (!readRemovedWatchlistItem(result))
    throw new RoomRequestError('The room watchlist returned an unexpected response.', 502);
}

export async function addWatchlistItemToQueue(roomId: string, item: RoomWatchlistItem): Promise<QueueItem> {
  return addLinkToRoomQueue(roomId, item.sourceUrl, item.title);
}

export async function updateRoomWatchlistTitle(roomId: string, itemId: string, title: string): Promise<RoomWatchlistItem> {
  const input = readRoomWatchlistTitleUpdate({ title });
  if (!input) throw new RoomRequestError('Provide a plain-text title under 120 characters.', 400);
  const result = await roomRequest(`${watchlistPath(roomId)}/${encodeURIComponent(itemId)}`, 'PATCH', input);
  const item = readCreatedWatchlistItem(result, roomId);
  if (!item || item.id.toLowerCase() !== itemId.toLowerCase() || item.title !== input.title)
    throw new RoomRequestError('The watchlist update could not be confirmed. Refresh before retrying.', 502);
  return item;
}
