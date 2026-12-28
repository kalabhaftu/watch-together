export const MIN_ROOM_CAPACITY = 2;
export const DEFAULT_ROOM_CAPACITY = 50;
export const MAX_ROOM_CAPACITY = 150;

export function isRoomCapacity(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) &&
    value >= MIN_ROOM_CAPACITY && value <= MAX_ROOM_CAPACITY;
}
