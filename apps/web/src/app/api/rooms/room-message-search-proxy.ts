import {
  readRoomMessageSearchQuery,
  readRoomMessageSearchResponse,
  type RoomMessageSearchQuery,
  type RoomMessageSearchResponse,
} from '../../../../../../packages/contracts/room-message-search';
import type { ProxyValidationResult } from './room-proxy-utils';

const SEARCH_QUERY_KEYS = new Set(['query', 'limit', 'cursor']);

export function parseRoomMessageSearchParams(
  params: URLSearchParams,
): ProxyValidationResult<RoomMessageSearchQuery> {
  const keys = [...params.keys()];
  if (
    keys.some((key) => !SEARCH_QUERY_KEYS.has(key)) ||
    params.getAll('query').length !== 1 ||
    params.getAll('limit').length > 1 ||
    params.getAll('cursor').length > 1
  ) {
    return { ok: false, message: 'Choose a search term and valid pagination options.' };
  }

  const rawLimit = params.get('limit');
  const rawCursor = params.get('cursor');
  const query = readRoomMessageSearchQuery({
    query: params.get('query'),
    ...(rawLimit !== null ? { limit: rawLimit } : {}),
    ...(rawCursor !== null ? { cursor: rawCursor } : {}),
  });
  return query
    ? { ok: true, value: query }
    : { ok: false, message: 'Choose a search term and valid pagination options.' };
}

export function readRoomMessageSearchResult(
  payload: unknown,
  roomId: string,
): RoomMessageSearchResponse | null {
  return readRoomMessageSearchResponse(payload, roomId);
}
