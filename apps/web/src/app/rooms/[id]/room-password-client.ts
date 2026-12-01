import { roomRequest, RoomRequestError } from '../../room-request';
import { isValidRoomPassword } from '../room-password-policy';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export async function updateRoomPassword(
  roomId: string,
  password: string | null,
): Promise<{ id: string; passwordProtected: boolean }> {
  if (!UUID_PATTERN.test(roomId)) throw new RoomRequestError('This room could not be identified.', 400);
  if (password !== null && !isValidRoomPassword(password)) {
    throw new RoomRequestError('Room passwords must be 8 to 128 characters.', 400);
  }

  const result = await roomRequest(
    `/api/rooms/${encodeURIComponent(roomId)}/password`,
    'PATCH',
    { password },
  );
  if (!isRecord(result) || !hasExactKeys(result, ['room']) || !isRecord(result.room) ||
    !hasExactKeys(result.room, ['id', 'passwordProtected']) || typeof result.room.id !== 'string' ||
    !UUID_PATTERN.test(result.room.id) || result.room.id.toLowerCase() !== roomId.toLowerCase() ||
    typeof result.room.passwordProtected !== 'boolean') {
    throw new RoomRequestError('The room service returned an unexpected password response.', 502);
  }
  return { id: result.room.id.toLowerCase(), passwordProtected: result.room.passwordProtected };
}
