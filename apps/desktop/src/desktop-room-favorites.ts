import { invoke } from '@tauri-apps/api/core';
import type { RoomSummary } from './desktop-contracts';
import { readDesktopRoomSummaryResponse } from './desktop-room-summary-contract';

export async function updateDesktopRoomFavorite(roomId: string, favorite: boolean): Promise<RoomSummary> {
  const result: unknown = await invoke('desktop_set_room_favorite', { roomId, favorite });
  const room = readDesktopRoomSummaryResponse(result);
  if (!room || room.id.toLowerCase() !== roomId.toLowerCase() || room.isFavorite !== favorite) {
    throw new Error('The room service returned an unexpected favorite state.');
  }
  return room;
}
