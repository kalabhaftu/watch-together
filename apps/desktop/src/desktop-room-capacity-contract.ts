export const MIN_ROOM_MEMBERS = 2;
export const MAX_ROOM_MEMBERS = 50;

export function isValidDesktopRoomCapacity(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) &&
    value >= MIN_ROOM_MEMBERS && value <= MAX_ROOM_MEMBERS;
}
