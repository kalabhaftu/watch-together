export type RoomQueueMoveDirection = 'up' | 'down' | 'first' | 'last';

export function readRoomQueueMoveDirection(value: unknown): RoomQueueMoveDirection | null {
  return value === 'up' || value === 'down' || value === 'first' || value === 'last' ? value : null;
}
