import { roomRequest, RoomRequestError } from '../../room-request';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function updateRoomLock(roomId: string, locked: boolean): Promise<{ id: string; locked: boolean }> {
  if (!UUID_PATTERN.test(roomId)) throw new RoomRequestError('This room could not be identified.', 400);

  const result = await roomRequest(
    `/api/rooms/${encodeURIComponent(roomId)}/lock`,
    'PATCH',
    { locked },
  );
  if (!isRecord(result) || !isRecord(result.room) || typeof result.room.id !== 'string' ||
    !UUID_PATTERN.test(result.room.id) || result.room.id.toLowerCase() !== roomId.toLowerCase() ||
    typeof result.room.locked !== 'boolean') {
    throw new RoomRequestError('The room service returned an unexpected response.', 502);
  }
  return { id: result.room.id.toLowerCase(), locked: result.room.locked };
}
