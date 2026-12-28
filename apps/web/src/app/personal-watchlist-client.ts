import {
  isPersonalWatchlistId,
  readPersonalWatchlistCreateResponse,
  readPersonalWatchlistList,
  readPersonalWatchlistRemoveResponse,
  type PersonalWatchlistItem,
} from './personal-watchlist-contract';
import { revalidateWatchlist, type WatchlistRevalidationCache } from './watchlist-conditional';

export type { PersonalWatchlistItem } from './personal-watchlist-contract';

export class PersonalWatchlistError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'PersonalWatchlistError';
  }
}

function isErrorPayload(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorMessage(value: unknown): string | null {
  return isErrorPayload(value) && typeof value.message === 'string' && value.message.length > 0 && value.message.length <= 240
    ? value.message
    : null;
}

async function request(path: string, method: 'GET' | 'POST' | 'DELETE', body?: unknown): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`/api/watchlist${path}`, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new PersonalWatchlistError('The watchlist service could not be reached. Try again shortly.', 0);
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    if (response.ok) throw new PersonalWatchlistError('The watchlist service returned an unexpected response.', 502);
  }
  if (!response.ok) {
    throw new PersonalWatchlistError(
      errorMessage(payload) ?? 'The watchlist request could not be completed.',
      response.status,
    );
  }
  return payload;
}

export async function loadPersonalWatchlist(cache?: WatchlistRevalidationCache<PersonalWatchlistItem>): Promise<PersonalWatchlistItem[]> {
  return revalidateWatchlist('/api/watchlist', cache, (value) => readPersonalWatchlistList(value)?.items ?? null,
    (message, status) => new PersonalWatchlistError(message, status));
}

export async function addPersonalWatchlistItem(sourceUrl: string, title?: string): Promise<PersonalWatchlistItem> {
  const body = title === undefined ? { sourceUrl } : { sourceUrl, title };
  const value = await request('', 'POST', body);
  const result = readPersonalWatchlistCreateResponse(value);
  if (!result) throw new PersonalWatchlistError('The watchlist service returned an unexpected response.', 502);
  return result.item;
}

export async function removePersonalWatchlistItem(itemId: string): Promise<void> {
  if (!isPersonalWatchlistId(itemId)) throw new PersonalWatchlistError('This watchlist item is invalid.', 400);
  const value = await request(`/${encodeURIComponent(itemId)}`, 'DELETE');
  if (!readPersonalWatchlistRemoveResponse(value)) {
    throw new PersonalWatchlistError('The watchlist service returned an unexpected response.', 502);
  }
}
