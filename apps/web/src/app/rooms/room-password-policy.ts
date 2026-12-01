export const ROOM_PASSWORD_MIN_CODE_POINTS = 8;
export const ROOM_PASSWORD_MAX_CODE_POINTS = 128;
export const ROOM_PASSWORD_INVALID_CODE = 'ROOM_PASSWORD_INVALID';
export const ROOM_PASSWORD_INVALID_MESSAGE = 'Room password is required or incorrect.';

export function isValidRoomPassword(value: string): boolean {
  const length = Array.from(value).length;
  return length >= ROOM_PASSWORD_MIN_CODE_POINTS && length <= ROOM_PASSWORD_MAX_CODE_POINTS;
}
