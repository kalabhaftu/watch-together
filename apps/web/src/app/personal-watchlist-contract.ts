import { isPlainMediaTitle, normalizeMediaUrl } from './media-source';

export type PersonalWatchlistItem = {
  id: string;
  sourceUrl: string;
  title: string;
  addedAt: string;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export function isPersonalWatchlistId(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export function readPersonalWatchlistItem(value: unknown): PersonalWatchlistItem | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'sourceUrl', 'title', 'addedAt'])) return null;
  const sourceUrl = normalizeMediaUrl(value.sourceUrl);
  return typeof value.id === 'string' && isPersonalWatchlistId(value.id) &&
    sourceUrl !== null && sourceUrl === value.sourceUrl &&
    isPlainMediaTitle(value.title) &&
    typeof value.addedAt === 'string' && value.addedAt.length <= 40 && Number.isFinite(Date.parse(value.addedAt))
    ? { id: value.id, sourceUrl, title: value.title, addedAt: value.addedAt }
    : null;
}

export function readPersonalWatchlistList(value: unknown): { items: PersonalWatchlistItem[] } | null {
  if (!isRecord(value) || !hasExactKeys(value, ['items']) || !Array.isArray(value.items) || value.items.length > 250) return null;
  const items = value.items.map(readPersonalWatchlistItem);
  return items.every((item): item is PersonalWatchlistItem => item !== null) ? { items } : null;
}

export function readPersonalWatchlistCreateInput(value: unknown): { sourceUrl: string; title?: string } | null {
  if (!isRecord(value)) return null;
  const keys = Object.keys(value);
  if (!Object.hasOwn(value, 'sourceUrl') || keys.some((key) => key !== 'sourceUrl' && key !== 'title')) return null;
  const sourceUrl = normalizeMediaUrl(value.sourceUrl);
  if (!sourceUrl) return null;
  if (!Object.hasOwn(value, 'title')) return { sourceUrl };
  if (!isPlainMediaTitle(value.title)) return null;
  return { sourceUrl, title: value.title };
}

export function readPersonalWatchlistCreateResponse(value: unknown): { item: PersonalWatchlistItem } | null {
  if (!isRecord(value) || !hasExactKeys(value, ['item'])) return null;
  const item = readPersonalWatchlistItem(value.item);
  return item ? { item } : null;
}

export function readPersonalWatchlistRemoveResponse(value: unknown): { removed: true } | null {
  return isRecord(value) && hasExactKeys(value, ['removed']) && value.removed === true
    ? { removed: true }
    : null;
}
