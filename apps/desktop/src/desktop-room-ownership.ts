import { invoke } from '@tauri-apps/api/core';
import type { RoomSummary } from './desktop-contracts';
import { readDesktopRoomSummaryResponse } from './desktop-room-summary-contract';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function readTransferredRoom(value: unknown, roomId: string, newOwnerId: string): RoomSummary | null {
  const room = readDesktopRoomSummaryResponse(value);
  if (!room) return null;
  if (
    room.id.toLowerCase() !== roomId.toLowerCase() ||
    room.ownerId.toLowerCase() !== newOwnerId.toLowerCase() ||
    room.role !== 'member'
  ) return null;
  return room;
}

export async function transferDesktopRoomOwnership(roomId: string, userId: string): Promise<RoomSummary> {
  if (!UUID_PATTERN.test(roomId) || !UUID_PATTERN.test(userId)) {
    throw new Error('Choose a valid current room member to receive ownership.');
  }

  const result = readTransferredRoom(
    await invoke<unknown>('desktop_transfer_room_ownership', { roomId, userId }),
    roomId,
    userId,
  );
  if (!result) throw new Error('The room service returned an unexpected ownership response.');
  return result;
}
