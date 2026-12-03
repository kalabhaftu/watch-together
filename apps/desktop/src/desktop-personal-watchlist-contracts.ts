import { isPlainDesktopMediaTitle, normalizeDesktopMediaUrl } from './desktop-media-source';

export const PERSONAL_WATCHLIST_LIMIT = 250;

export type PersonalWatchlistItem = {
  id: string;
  sourceUrl: string;
  title: string;
  addedAt: string;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export function readPersonalWatchlistItem(value: unknown): PersonalWatchlistItem | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'sourceUrl', 'title', 'addedAt'])) return null;
  return typeof value.id === 'string' && UUID_PATTERN.test(value.id) &&
    typeof value.sourceUrl === 'string' && normalizeDesktopMediaUrl(value.sourceUrl) === value.sourceUrl &&
    isPlainDesktopMediaTitle(value.title) &&
    typeof value.addedAt === 'string' && value.addedAt.length <= 40 && Number.isFinite(Date.parse(value.addedAt))
    ? { id: value.id, sourceUrl: value.sourceUrl, title: value.title, addedAt: value.addedAt }
    : null;
}

export function readPersonalWatchlistItemsResponse(value: unknown): PersonalWatchlistItem[] | null {
  if (!isRecord(value) || !hasExactKeys(value, ['items']) || !Array.isArray(value.items) ||
    value.items.length > PERSONAL_WATCHLIST_LIMIT) return null;
  const items = value.items.map(readPersonalWatchlistItem);
  return items.every((item): item is PersonalWatchlistItem => item !== null) ? items : null;
}

export function readPersonalWatchlistItemResponse(value: unknown): PersonalWatchlistItem | null {
  if (!isRecord(value) || !hasExactKeys(value, ['item'])) return null;
  return readPersonalWatchlistItem(value.item);
}

export function isPersonalWatchlistRemovalResponse(value: unknown): boolean {
  return isRecord(value) && hasExactKeys(value, ['removed']) && value.removed === true;
}

