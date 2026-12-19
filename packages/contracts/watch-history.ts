export type WatchHistoryItem = {
  id: string;
  sourceUrl: string;
  title: string;
  positionMs: number;
  durationMs: number;
  lastWatchedAt: string;
};

export type RecordWatchHistoryInput = {
  expectedAccountId: string;
  sourceUrl: string;
  title?: string;
  positionMs: number;
  durationMs: number;
};

export type WatchHistoryValidationOptions = {
  allowInsecureLocalhost?: boolean;
  trimUrl?: boolean;
};

export const WATCH_HISTORY_MAX_TIME_MS = 7 * 24 * 60 * 60 * 1_000;
export const WATCH_HISTORY_MAX_ITEMS = 500;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export function normalizeWatchHistoryUrl(
  value: unknown,
  { allowInsecureLocalhost = false, trimUrl = false }: WatchHistoryValidationOptions = {},
): string | null {
  if (typeof value !== 'string') return null;
  if (new TextEncoder().encode(value).byteLength > 2_048 || CONTROL_CHARACTERS.test(value)) return null;
  const source = trimUrl ? value.trim() : value;

  try {
    const url = new URL(source);
    if (!url.hostname || url.username || url.password) return null;
    if (url.protocol === 'https:') return url.toString();
    const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    return allowInsecureLocalhost && localHost && url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function isPlainWatchHistoryTitle(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value === value.trim() &&
    Array.from(value).length <= 120 && new TextEncoder().encode(value).byteLength <= 480 &&
    !CONTROL_CHARACTERS.test(value);
}

function isTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) &&
    value >= 0 && value <= WATCH_HISTORY_MAX_TIME_MS;
}

export function isWatchHistoryId(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function readRecordWatchHistoryInput(
  value: unknown,
  options: WatchHistoryValidationOptions = {},
): RecordWatchHistoryInput | null {
  if (!isRecord(value)) return null;
  const keys = Object.keys(value);
  const allowed = keys.every((key) => key === 'expectedAccountId' || key === 'sourceUrl' || key === 'title' || key === 'positionMs' || key === 'durationMs');
  if (
    !allowed ||
    !isWatchHistoryId(value.expectedAccountId) ||
    !Object.hasOwn(value, 'sourceUrl') ||
    !Object.hasOwn(value, 'positionMs') ||
    !Object.hasOwn(value, 'durationMs')
  ) return null;

  const sourceUrl = normalizeWatchHistoryUrl(value.sourceUrl, options);
  if (!sourceUrl || !isTime(value.positionMs) || !isTime(value.durationMs)) return null;
  if (Object.hasOwn(value, 'title') && !isPlainWatchHistoryTitle(value.title)) return null;
  return {
    expectedAccountId: value.expectedAccountId.toLowerCase(),
    sourceUrl,
    ...(Object.hasOwn(value, 'title') ? { title: value.title as string } : {}),
    positionMs: value.positionMs,
    durationMs: value.durationMs,
  };
}

export function isWatchHistoryItem(
  value: unknown,
  options: WatchHistoryValidationOptions = {},
): value is WatchHistoryItem {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'sourceUrl', 'title', 'positionMs', 'durationMs', 'lastWatchedAt'])) {
    return false;
  }
  const sourceUrl = normalizeWatchHistoryUrl(value.sourceUrl, options);
  return isWatchHistoryId(value.id) &&
    sourceUrl !== null && sourceUrl === value.sourceUrl &&
    isPlainWatchHistoryTitle(value.title) &&
    isTime(value.positionMs) && isTime(value.durationMs) &&
    typeof value.lastWatchedAt === 'string' &&
    value.lastWatchedAt.length >= 20 && value.lastWatchedAt.length <= 40 &&
    value.lastWatchedAt.includes('T') && value.lastWatchedAt.endsWith('Z') &&
    Number.isFinite(Date.parse(value.lastWatchedAt));
}

export function readWatchHistoryList(
  value: unknown,
  options: WatchHistoryValidationOptions = {},
): { items: WatchHistoryItem[] } | null {
  if (
    !isRecord(value) || !hasExactKeys(value, ['items']) ||
    !Array.isArray(value.items) || value.items.length > WATCH_HISTORY_MAX_ITEMS
  ) return null;
  const items = value.items.filter((item): item is WatchHistoryItem => isWatchHistoryItem(item, options));
  return items.length === value.items.length ? { items } : null;
}

export function readWatchHistoryCreate(
  value: unknown,
  options: WatchHistoryValidationOptions = {},
): { item: WatchHistoryItem } | null {
  if (!isRecord(value) || !hasExactKeys(value, ['item'])) return null;
  return isWatchHistoryItem(value.item, options) ? { item: value.item } : null;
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
