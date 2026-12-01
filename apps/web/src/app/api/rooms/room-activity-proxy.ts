import { readRoomActivityPage, type RoomActivityPage } from '../../room-activity-contract';
import type { ProxyValidationResult } from './room-proxy-utils';

export type RoomActivityPagination = { limit: number; before: string | null };

export function parseRoomActivityPagination(query: URLSearchParams): ProxyValidationResult<RoomActivityPagination> {
  const keys = [...query.keys()];
  if (
    keys.some((key) => key !== 'limit' && key !== 'before') ||
    query.getAll('limit').length > 1 || query.getAll('before').length > 1
  ) return { ok: false, message: 'Choose valid activity pagination options.' };

  const rawLimit = query.get('limit');
  const limit = rawLimit === null ? 30 : Number(rawLimit);
  const before = query.get('before');
  if (
    (rawLimit !== null && !/^[1-9][0-9]*$/.test(rawLimit)) ||
    !Number.isSafeInteger(limit) || limit < 1 || limit > 50 ||
    (before !== null && !/^[\x21-\x7e]{1,512}$/.test(before))
  ) return { ok: false, message: 'Choose valid activity pagination options.' };

  return { ok: true, value: { limit, before } };
}

export function readRoomActivityResponse(value: unknown, limit: number, before: string | null): RoomActivityPage | null {
  const page = readRoomActivityPage(value, limit);
  if (!page || (before !== null && page.nextCursor === before)) return null;
  return page;
}
