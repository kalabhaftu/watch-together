import { roomRequest, RoomRequestError } from '../../room-request';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export async function updateRoomCapacity(roomId: string, maxMembers: number): Promise<{ id: string; maxMembers: number }> {
  if (!UUID_PATTERN.test(roomId)) throw new RoomRequestError('This room could not be identified.', 400);
  if (!Number.isSafeInteger(maxMembers) || maxMembers < 2 || maxMembers > 50) {
    throw new RoomRequestError('Choose a whole participant limit from 2 to 50.', 400);
  }

  const result = await roomRequest(
    `/api/rooms/${encodeURIComponent(roomId)}/capacity`,
    'PATCH',
    { maxMembers },
  );
  if (!isRecord(result) || !hasExactKeys(result, ['room']) || !isRecord(result.room) ||
    !hasExactKeys(result.room, ['id', 'maxMembers']) || typeof result.room.id !== 'string' ||
    !UUID_PATTERN.test(result.room.id) || result.room.id.toLowerCase() !== roomId.toLowerCase() ||
    typeof result.room.maxMembers !== 'number' || !Number.isSafeInteger(result.room.maxMembers) ||
    result.room.maxMembers < 2 || result.room.maxMembers > 50) {
    throw new RoomRequestError('The room service returned an unexpected capacity response.', 502);
  }
  return { id: result.room.id.toLowerCase(), maxMembers: result.room.maxMembers };
}
