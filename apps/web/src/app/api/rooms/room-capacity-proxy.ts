import { ID_PATTERN, isRecord, type ProxyValidationResult } from './room-proxy-utils';
import { isRoomCapacity, MIN_ROOM_CAPACITY, MAX_ROOM_CAPACITY } from '../../../../../../packages/contracts/room-capacity';

export type RoomCapacityRoute = {
  path: string;
  kind: 'capacity-update';
  roomId: string;
};

export function matchRoomCapacityRoute(method: string, segments: string[]): RoomCapacityRoute | null {
  if (
    method !== 'PATCH' || segments.length !== 2 || segments[1] !== 'capacity' ||
    !ID_PATTERN.test(segments[0] ?? '')
  ) return null;

  const roomId = segments[0]!.toLowerCase();
  return { path: `/rooms/${roomId}/capacity`, kind: 'capacity-update', roomId };
}

export function parseRoomCapacityBody(value: Record<string, unknown>): ProxyValidationResult<{ maxMembers: number }> {
  const maxMembers = value.maxMembers;
  if (
    Object.keys(value).length !== 1 || !Object.hasOwn(value, 'maxMembers') ||
    !isRoomCapacity(maxMembers)
  ) {
    return { ok: false, message: `Choose a whole participant limit from ${MIN_ROOM_CAPACITY} to ${MAX_ROOM_CAPACITY}.` };
  }
  return { ok: true, value: { maxMembers } };
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export function readRoomCapacityResponse(
  value: unknown,
  expectedRoomId: string,
): { room: { id: string; maxMembers: number } } | null {
  if (!isRecord(value) || !hasExactKeys(value, ['room']) || !isRecord(value.room) ||
    !hasExactKeys(value.room, ['id', 'maxMembers'])) return null;
  const id = value.room.id;
  const maxMembers = value.room.maxMembers;
  if (
    typeof id !== 'string' || !ID_PATTERN.test(id) || id.toLowerCase() !== expectedRoomId ||
    !isRoomCapacity(maxMembers)
  ) return null;
  return { room: { id: id.toLowerCase(), maxMembers } };
}
