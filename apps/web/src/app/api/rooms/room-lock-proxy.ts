import type { ProxyValidationResult } from './room-proxy-utils';
import { ID_PATTERN, isRecord } from './room-proxy-utils';

export type RoomLockRoute = {
  path: string;
  kind: 'lock-update';
  roomId: string;
};

export function matchRoomLockRoute(method: string, segments: string[]): RoomLockRoute | null {
  if (
    method !== 'PATCH' || segments.length !== 2 || segments[1] !== 'lock' ||
    !ID_PATTERN.test(segments[0] ?? '')
  ) return null;

  const roomId = segments[0]!.toLowerCase();
  return { path: `/rooms/${roomId}/lock`, kind: 'lock-update', roomId };
}

export function parseRoomLockBody(value: Record<string, unknown>): ProxyValidationResult<{ locked: boolean }> {
  if (Object.keys(value).length !== 1 || typeof value.locked !== 'boolean') {
    return { ok: false, message: 'Send only a boolean locked value.' };
  }
  return { ok: true, value: { locked: value.locked } };
}

export function readRoomLockResponse(value: unknown, expectedRoomId: string): { room: { id: string; locked: boolean } } | null {
  if (!isRecord(value) || !isRecord(value.room)) return null;
  const id = value.room.id;
  const locked = value.room.locked;
  if (typeof id !== 'string' || !ID_PATTERN.test(id) || id.toLowerCase() !== expectedRoomId || typeof locked !== 'boolean') {
    return null;
  }
  return { room: { id: id.toLowerCase(), locked } };
}
