import { isPlainDesktopMediaTitle, normalizeDesktopMediaUrl } from './desktop-media-source';

export type DesktopWatchHistoryItem = {
  id: string;
  sourceUrl: string;
  title: string;
  positionMs: number;
  durationMs: number;
  lastWatchedAt: string;
};

const MAX_HISTORY_ITEMS = 500;
const MAX_TIME_MS = 7 * 24 * 60 * 60 * 1_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isDesktopWatchHistoryItem(value: unknown): value is DesktopWatchHistoryItem {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return Object.keys(item).length === 6 &&
    typeof item.id === 'string' && UUID_PATTERN.test(item.id) &&
    typeof item.sourceUrl === 'string' && normalizeDesktopMediaUrl(item.sourceUrl) === item.sourceUrl &&
    isPlainDesktopMediaTitle(item.title) &&
    Number.isSafeInteger(item.positionMs) && Number(item.positionMs) >= 0 && Number(item.positionMs) <= MAX_TIME_MS &&
    Number.isSafeInteger(item.durationMs) && Number(item.durationMs) >= 0 && Number(item.durationMs) <= MAX_TIME_MS &&
    typeof item.lastWatchedAt === 'string' && item.lastWatchedAt.length >= 20 && item.lastWatchedAt.length <= 40 &&
    item.lastWatchedAt.includes('T') && item.lastWatchedAt.endsWith('Z') && Number.isFinite(Date.parse(item.lastWatchedAt));
}

export function isDesktopWatchHistoryResponse(value: unknown): value is { items: DesktopWatchHistoryItem[] } {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const response = value as Record<string, unknown>;
  return Object.keys(response).length === 1 && Array.isArray(response.items) &&
    response.items.length <= MAX_HISTORY_ITEMS && response.items.every(isDesktopWatchHistoryItem);
}

export const DESKTOP_WATCH_HISTORY_LIMIT = MAX_HISTORY_ITEMS;
export const DESKTOP_WATCH_HISTORY_MAX_TIME_MS = MAX_TIME_MS;
