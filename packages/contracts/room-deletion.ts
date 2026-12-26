export type RoomDeletionRequest = { confirmation: 'DELETE' };

export function readRoomDeletionRequest(value: unknown): RoomDeletionRequest | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  return Object.keys(input).length === 1 && input.confirmation === 'DELETE' ? { confirmation: 'DELETE' } : null;
}
