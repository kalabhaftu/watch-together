import { isPlainMediaTitle, normalizeMediaUrl } from '../media-source';

export type WatchHistoryItem = {
  id: string;
  sourceUrl: string;
  title: string;
  positionMs: number;
  durationMs: number;
  lastWatchedAt: string;
};

export type RecordWatchHistoryInput = {
  sourceUrl: string;
  title?: string;
  positionMs: number;
  durationMs: number;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_DURATION_MS = 7 * 24 * 60 * 60 * 1_000;
const MAX_HISTORY_ITEMS = 500;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isPosition(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= MAX_DURATION_MS;
}

export function isWatchHistoryId(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export function readRecordWatchHistoryInput(value: unknown): RecordWatchHistoryInput | null {
  if (!isRecord(value)) return null;
  const keys = Object.keys(value);
  const allowed = keys.every((key) => key === 'sourceUrl' || key === 'title' || key === 'positionMs' || key === 'durationMs');
  if (
    !allowed ||
    !Object.hasOwn(value, 'sourceUrl') ||
    !Object.hasOwn(value, 'positionMs') ||
    !Object.hasOwn(value, 'durationMs')
  ) return null;

  const sourceUrl = normalizeMediaUrl(value.sourceUrl);
  if (!sourceUrl || !isPosition(value.positionMs) || !isPosition(value.durationMs)) return null;
  if (Object.hasOwn(value, 'title') && !isPlainMediaTitle(value.title)) return null;
  return {
    sourceUrl,
    ...(Object.hasOwn(value, 'title') ? { title: value.title as string } : {}),
    positionMs: value.positionMs,
    durationMs: value.durationMs,
  };
}

function readWatchHistoryItem(value: unknown): WatchHistoryItem | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'sourceUrl', 'title', 'positionMs', 'durationMs', 'lastWatchedAt'])) {
    return null;
  }
  const sourceUrl = normalizeMediaUrl(value.sourceUrl);
  if (
    typeof value.id !== 'string' || !isWatchHistoryId(value.id) ||
    !sourceUrl || sourceUrl !== value.sourceUrl ||
    !isPlainMediaTitle(value.title) ||
    !isPosition(value.positionMs) || !isPosition(value.durationMs) ||
    typeof value.lastWatchedAt !== 'string' || value.lastWatchedAt.length > 40 ||
    !Number.isFinite(Date.parse(value.lastWatchedAt))
  ) return null;
  return {
    id: value.id,
    sourceUrl,
    title: value.title,
    positionMs: value.positionMs,
    durationMs: value.durationMs,
    lastWatchedAt: value.lastWatchedAt,
  };
}

export function readWatchHistoryList(value: unknown): { items: WatchHistoryItem[] } | null {
  if (
    !isRecord(value) || !hasExactKeys(value, ['items']) ||
    !Array.isArray(value.items) || value.items.length > MAX_HISTORY_ITEMS
  ) return null;
  const items = value.items.map(readWatchHistoryItem);
  return items.every((item): item is WatchHistoryItem => item !== null) ? { items } : null;
}

export function readWatchHistoryCreate(value: unknown): { item: WatchHistoryItem } | null {
  if (!isRecord(value) || !hasExactKeys(value, ['item'])) return null;
  const item = readWatchHistoryItem(value.item);
  return item ? { item } : null;
}

export function readWatchHistoryRemove(value: unknown): { removed: true } | null {
  return isRecord(value) && hasExactKeys(value, ['removed']) && value.removed === true
    ? { removed: true }
    : null;
}

export function readWatchHistoryClear(value: unknown): { cleared: true } | null {
  return isRecord(value) && hasExactKeys(value, ['cleared']) && value.cleared === true
    ? { cleared: true }
    : null;
}
