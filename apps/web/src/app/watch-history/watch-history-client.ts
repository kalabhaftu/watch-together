import {
  isWatchHistoryId,
  readRecordWatchHistoryInput,
  readWatchHistoryClear,
  readWatchHistoryCreate,
  readWatchHistoryList,
  readWatchHistoryRemove,
  type RecordWatchHistoryInput,
  type WatchHistoryItem,
} from './watch-history-contract';

export type { RecordWatchHistoryInput, WatchHistoryItem } from './watch-history-contract';

export class WatchHistoryError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'WatchHistoryError';
  }
}

function errorMessage(value: unknown): string | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) &&
    'message' in value && typeof value.message === 'string' &&
    value.message.length > 0 && value.message.length <= 240
    ? value.message
    : null;
}

async function request(method: 'GET' | 'POST' | 'DELETE', path = '', body?: unknown): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`/api/watch-history${path}`, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new WatchHistoryError('The watch history service could not be reached. Try again shortly.', 0);
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    if (response.ok) throw new WatchHistoryError('The watch history service returned an unexpected response.', 502);
  }
  if (!response.ok) {
    throw new WatchHistoryError(
      errorMessage(payload) ?? 'The watch history request could not be completed.',
      response.status,
    );
  }
  return payload;
}

export async function loadWatchHistory(): Promise<WatchHistoryItem[]> {
  const result = readWatchHistoryList(await request('GET'));
  if (!result) throw new WatchHistoryError('The watch history service returned an unexpected response.', 502);
  return result.items;
}

export async function recordWatchHistory(input: RecordWatchHistoryInput): Promise<WatchHistoryItem> {
  const validated = readRecordWatchHistoryInput(input);
  if (!validated) throw new WatchHistoryError('This media progress could not be saved.', 400);
  const result = readWatchHistoryCreate(await request('POST', '', validated));
  if (!result) throw new WatchHistoryError('The watch history service returned an unexpected response.', 502);
  return result.item;
}

export async function removeWatchHistoryItem(itemId: string): Promise<void> {
  if (!isWatchHistoryId(itemId)) throw new WatchHistoryError('This history item is invalid.', 400);
  const result = readWatchHistoryRemove(await request('DELETE', `/${encodeURIComponent(itemId)}`));
  if (!result) throw new WatchHistoryError('The watch history service returned an unexpected response.', 502);
}

export async function clearWatchHistory(): Promise<void> {
  const result = readWatchHistoryClear(await request('DELETE'));
  if (!result) throw new WatchHistoryError('The watch history service returned an unexpected response.', 502);
}
