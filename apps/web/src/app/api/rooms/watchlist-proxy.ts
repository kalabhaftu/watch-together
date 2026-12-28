import { readRoomWatchlistTitleUpdate } from '../../../../../../packages/contracts/room-watchlist-title';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type WatchlistItem = {
  id: string;
  roomId: string;
  sourceUrl: string;
  title: string;
  addedByUserId: string;
  addedAt: string;
};

export type WatchlistRoute = {
  kind: 'watchlist-list' | 'watchlist-create' | 'watchlist-remove' | 'watchlist-update';
  roomId: string;
  itemId?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function safeMediaUrl(value: unknown): string | null {
  if (
    typeof value !== 'string' || new TextEncoder().encode(value).byteLength > 2_048 ||
    /[\u0000-\u001f\u007f-\u009f]/u.test(value)
  ) return null;
  try {
    const url = new URL(value);
    if (!url.hostname || url.username || url.password) return null;
    if (url.protocol === 'https:') return url.toString();
    return process.env.NODE_ENV === 'development' && url.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

function isPlainTitle(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value === value.trim() &&
    Array.from(value).length <= 120 && new TextEncoder().encode(value).byteLength <= 480 &&
    !/[\u0000-\u001f\u007f-\u009f]/u.test(value);
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));
}

export function matchWatchlistRoute(method: string, segments: string[]): WatchlistRoute | null {
  if (segments.length === 2 && UUID_PATTERN.test(segments[0] ?? '') && segments[1] === 'watchlist') {
    const roomId = segments[0]!.toLowerCase();
    if (method === 'GET') return { kind: 'watchlist-list', roomId };
    if (method === 'POST') return { kind: 'watchlist-create', roomId };
  }
  if (
    segments.length === 3 && UUID_PATTERN.test(segments[0] ?? '') && segments[1] === 'watchlist' &&
    UUID_PATTERN.test(segments[2] ?? '') && (method === 'DELETE' || method === 'PATCH')
  ) {
    return {
      kind: method === 'PATCH' ? 'watchlist-update' : 'watchlist-remove',
      roomId: segments[0]!.toLowerCase(),
      itemId: segments[2]!.toLowerCase(),
    };
  }
  return null;
}

export function parseWatchlistCreateBody(value: unknown): { sourceUrl: string; title?: string } | null {
  if (!isRecord(value)) return null;
  const keys = Object.keys(value);
  if (
    (keys.length !== 1 && keys.length !== 2) ||
    !Object.hasOwn(value, 'sourceUrl') ||
    keys.some((key) => key !== 'sourceUrl' && key !== 'title')
  ) return null;

  const sourceUrl = safeMediaUrl(value.sourceUrl);
  if (!sourceUrl) return null;
  if (!Object.hasOwn(value, 'title')) return { sourceUrl };
  const title = typeof value.title === 'string' ? value.title.trim() : '';
  if (!isPlainTitle(title)) return null;
  return { sourceUrl, title };
}

function readWatchlistItem(value: unknown, expectedRoomId: string): WatchlistItem | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'roomId', 'sourceUrl', 'title', 'addedByUserId', 'addedAt'])) return null;
  const { id, roomId, sourceUrl, title, addedByUserId, addedAt } = value;
  const normalizedUrl = safeMediaUrl(sourceUrl);
  if (
    typeof id !== 'string' || !UUID_PATTERN.test(id) ||
    typeof roomId !== 'string' || !UUID_PATTERN.test(roomId) || roomId.toLowerCase() !== expectedRoomId.toLowerCase() ||
    !normalizedUrl || normalizedUrl !== sourceUrl || !isPlainTitle(title) ||
    typeof addedByUserId !== 'string' || !UUID_PATTERN.test(addedByUserId) ||
    !isTimestamp(addedAt)
  ) return null;
  return { id, roomId, sourceUrl, title, addedByUserId, addedAt };
}

export function readWatchlistList(value: unknown, expectedRoomId: string): { items: WatchlistItem[] } | null {
  if (!isRecord(value) || !hasExactKeys(value, ['items']) || !Array.isArray(value.items) || value.items.length > 100) return null;
  const items = value.items.map((item) => readWatchlistItem(item, expectedRoomId));
  return items.every((item): item is WatchlistItem => item !== null) ? { items } : null;
}

export function readWatchlistCreate(value: unknown, expectedRoomId: string): { item: WatchlistItem } | null {
  if (!isRecord(value) || !hasExactKeys(value, ['item'])) return null;
  const item = readWatchlistItem(value.item, expectedRoomId);
  return item ? { item } : null;
}

export function readWatchlistRemove(value: unknown): { removed: true } | null {
  return isRecord(value) && hasExactKeys(value, ['removed']) && value.removed === true
    ? { removed: true }
    : null;
}

export function parseWatchlistTitleBody(value: unknown) {
  const input = readRoomWatchlistTitleUpdate(value);
  return input ? { ok: true as const, value: input } :
    { ok: false as const, message: 'Provide a plain-text title under 120 characters.' };
}
