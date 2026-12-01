import { NextResponse } from 'next/server';
import {
  isValidRoomPassword,
  ROOM_PASSWORD_INVALID_CODE,
  ROOM_PASSWORD_INVALID_MESSAGE,
} from '../../rooms/room-password-policy';
import { ID_PATTERN, isRecord, type ProxyValidationResult } from './room-proxy-utils';

export type RoomPasswordRoute = {
  path: string;
  kind: 'password-update';
  roomId: string;
};

export function matchRoomPasswordRoute(method: string, segments: string[]): RoomPasswordRoute | null {
  if (
    method !== 'PATCH' || segments.length !== 2 || segments[1] !== 'password' ||
    !ID_PATTERN.test(segments[0] ?? '')
  ) return null;

  const roomId = segments[0]!.toLowerCase();
  return { path: `/rooms/${roomId}/password`, kind: 'password-update', roomId };
}

export function parseRoomPasswordBody(
  value: Record<string, unknown>,
): ProxyValidationResult<{ password: string | null }> {
  if (Object.keys(value).length !== 1 || !Object.hasOwn(value, 'password')) {
    return { ok: false, message: 'Send one room password or null to remove it.' };
  }
  if (value.password !== null && (typeof value.password !== 'string' || !isValidRoomPassword(value.password))) {
    return { ok: false, message: 'Room passwords must be 8 to 128 characters.' };
  }
  return { ok: true, value: { password: value.password as string | null } };
}

export function readRoomPasswordResponse(
  value: unknown,
  expectedRoomId: string,
): { room: { id: string; passwordProtected: boolean } } | null {
  if (!isRecord(value) || !hasExactKeys(value, ['room']) || !isRecord(value.room) ||
    !hasExactKeys(value.room, ['id', 'passwordProtected'])) return null;
  const { id, passwordProtected } = value.room;
  if (
    typeof id !== 'string' || !ID_PATTERN.test(id) || id.toLowerCase() !== expectedRoomId ||
    typeof passwordProtected !== 'boolean'
  ) return null;
  return { room: { id: id.toLowerCase(), passwordProtected } };
}

export async function roomPasswordErrorResponse(upstream: Response): Promise<NextResponse | null> {
  if (upstream.status !== 403) return null;
  let payload: unknown;
  try {
    payload = await upstream.clone().json();
  } catch {
    return null;
  }
  if (!isRecord(payload) || payload.code !== ROOM_PASSWORD_INVALID_CODE) return null;
  return NextResponse.json(
    { code: ROOM_PASSWORD_INVALID_CODE, message: ROOM_PASSWORD_INVALID_MESSAGE },
    { status: 403, headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } },
  );
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}
