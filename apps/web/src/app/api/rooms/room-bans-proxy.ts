import { isRoomBanCursor, readRoomBanPage, type RoomBanPage } from '../../../../../../packages/contracts/room-bans';
import type { ProxyValidationResult } from './room-proxy-utils';

export type RoomBanPagination = { limit: number; cursor: string | null };

export function parseRoomBanPagination(query: URLSearchParams): ProxyValidationResult<RoomBanPagination> {
  const keys = [...query.keys()];
  if (
    keys.some((key) => key !== 'limit' && key !== 'cursor') ||
    query.getAll('limit').length > 1 || query.getAll('cursor').length > 1
  ) return { ok: false, message: 'Choose valid room ban pagination options.' };

  const rawLimit = query.get('limit');
  const limit = rawLimit === null ? 50 : Number(rawLimit);
  const cursor = query.get('cursor');
  if (
    (rawLimit !== null && !/^[1-9][0-9]*$/.test(rawLimit)) ||
    !Number.isSafeInteger(limit) || limit < 1 || limit > 50 ||
    (cursor !== null && !isRoomBanCursor(cursor))
  ) return { ok: false, message: 'Choose valid room ban pagination options.' };

  return { ok: true, value: { limit, cursor: cursor?.toLowerCase() ?? null } };
}

export function readRoomBanResponse(
  value: unknown,
  limit: number,
  cursor: string | null,
): RoomBanPage | null {
  const page = readRoomBanPage(value, limit);
  if (!page || (cursor !== null && page.nextCursor === cursor)) return null;
  return page;
}

export function isRoomBanMutationSuccess(status: number): boolean {
  return status === 204;
}
