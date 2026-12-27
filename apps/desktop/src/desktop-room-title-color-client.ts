import { invoke } from '@tauri-apps/api/core';
import {
  readRoomTitleColor, readRoomTitleColorUpdate, type RoomTitleColor,
} from '../../../packages/contracts/room-title-color';

function readResponse(value: unknown, roomId: string): RoomTitleColor {
  const result = readRoomTitleColor(value, roomId);
  if (!result) throw new Error('The room title color response was invalid.');
  return result;
}

export async function getDesktopRoomTitleColor(roomId: string): Promise<RoomTitleColor> {
  const normalizedId = roomId.toLowerCase();
  return readResponse(await invoke<unknown>('desktop_get_room_title_color', { roomId: normalizedId }), normalizedId);
}

export async function updateDesktopRoomTitleColor(roomId: string, color: string | null): Promise<RoomTitleColor> {
  const input = readRoomTitleColorUpdate({ color });
  if (!input) throw new Error('Choose a valid six-digit hex color.');
  const normalizedId = roomId.toLowerCase();
  const result = readResponse(await invoke<unknown>('desktop_update_room_title_color', { roomId: normalizedId, color: input.color }), normalizedId);
  if (!result.canManage || result.color !== input.color) throw new Error('The room title color update could not be confirmed.');
  return result;
}
