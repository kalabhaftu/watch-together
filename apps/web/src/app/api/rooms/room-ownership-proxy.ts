import { roomSummary, type SummaryRoom } from './room-directory-proxy';
import { ID_PATTERN, isRecord, type ProxyValidationResult } from './room-proxy-utils';

export type RoomOwnershipRoute = {
  path: string;
  kind: 'ownership-transfer';
  roomId: string;
};

export function matchRoomOwnershipRoute(method: string, segments: string[]): RoomOwnershipRoute | null {
  if (
    method !== 'PATCH' || segments.length !== 2 || segments[1] !== 'owner' ||
    !ID_PATTERN.test(segments[0] ?? '')
  ) return null;

  const roomId = segments[0]!.toLowerCase();
  return { path: `/rooms/${roomId}/owner`, kind: 'ownership-transfer', roomId };
}

export function parseRoomOwnershipBody(value: Record<string, unknown>): ProxyValidationResult<{ userId: string }> {
  if (Object.keys(value).length !== 1 || !Object.hasOwn(value, 'userId') ||
    typeof value.userId !== 'string' || !ID_PATTERN.test(value.userId)) {
    return { ok: false, message: 'Choose one valid room member to receive ownership.' };
  }
  return { ok: true, value: { userId: value.userId.toLowerCase() } };
}

export function readRoomOwnershipResponse(
  value: unknown,
  roomId: string,
  targetId: string,
): { room: SummaryRoom } | null {
  if (!isRecord(value)) return null;
  const room = roomSummary(value.room);
  if (!room || room.id.toLowerCase() !== roomId || room.ownerId.toLowerCase() !== targetId || room.role !== 'member') {
    return null;
  }
  return { room };
}
