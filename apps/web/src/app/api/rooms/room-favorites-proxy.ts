import { readRoomSummary, type RoomSummary } from '../../../../../../packages/contracts/room-summary';
import { ID_PATTERN, isRecord, type ProxyValidationResult } from './room-proxy-utils';

export type RoomFavoriteRoute = {
  path: string;
  kind: 'favorite-update';
  roomId: string;
};

export function matchRoomFavoriteRoute(method: string, segments: string[]): RoomFavoriteRoute | null {
  if (
    method !== 'PATCH' || segments.length !== 2 || segments[1] !== 'favorite' ||
    !ID_PATTERN.test(segments[0] ?? '')
  ) return null;

  const roomId = segments[0]!.toLowerCase();
  return { path: `/rooms/${roomId}/favorite`, kind: 'favorite-update', roomId };
}

export function parseRoomFavoriteBody(value: Record<string, unknown>): ProxyValidationResult<{ favorite: boolean }> {
  if (
    Object.keys(value).length !== 1 || !Object.hasOwn(value, 'favorite') ||
    typeof value.favorite !== 'boolean'
  ) return { ok: false, message: 'Send only a boolean favorite value.' };
  return { ok: true, value: { favorite: value.favorite } };
}

export function readRoomFavoriteResponse(
  value: unknown,
  expectedRoomId: string,
  expectedFavorite: boolean,
): { room: RoomSummary } | null {
  if (!isRecord(value) || Object.keys(value).length !== 1 || !Object.hasOwn(value, 'room')) return null;
  const room = readRoomSummary(value.room);
  if (!room || room.id.toLowerCase() !== expectedRoomId || room.isFavorite !== expectedFavorite) return null;
  return { room };
}
