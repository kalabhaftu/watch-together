const ROOM_PASSWORD_ERROR = 'ROOM_PASSWORD_INVALID';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isValidDesktopRoomPassword(value: string): boolean {
  const length = Array.from(value).length;
  return length >= 8 && length <= 128;
}

export function isDesktopRoomPasswordFailure(value: unknown): boolean {
  if (typeof value === 'string') return value.includes(ROOM_PASSWORD_ERROR);
  return isRecord(value) && value.code === ROOM_PASSWORD_ERROR;
}
