import { invoke } from '@tauri-apps/api/core';
import type { RoomSummary } from './desktop-contracts';
import { readDesktopRoomList } from './desktop-room-summary-contract';

export async function listDesktopRooms(): Promise<RoomSummary[]> {
  const result: unknown = await invoke('desktop_list_rooms');
  const rooms = readDesktopRoomList(result);
  if (!rooms) throw new Error('The room service returned an unexpected list.');
  return rooms;
}
