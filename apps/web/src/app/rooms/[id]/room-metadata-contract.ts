import { readRoomSummary, type RoomSummary } from '../../room-contracts';

export type RoomMetadata = RoomSummary & { description: string };

export function readRoomMetadataResponse(value: unknown): RoomMetadata | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const payload = value as Record<string, unknown>;
  if (typeof payload.room !== 'object' || payload.room === null || Array.isArray(payload.room)) return null;
  const roomValue = payload.room as Record<string, unknown>;
  const room = readRoomSummary(roomValue);
  const description = roomValue.description;
  if (!room || typeof description !== 'string' || Array.from(description).length > 500 || /\u0000/u.test(description)) {
    return null;
  }
  return { ...room, description };
}
