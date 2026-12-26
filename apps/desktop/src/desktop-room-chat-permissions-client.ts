import { invoke } from '@tauri-apps/api/core';
import { readRoomChatPermissions, type RoomChatPermissions } from '../../../packages/contracts/room-chat-permissions';

function readResponse(value: unknown): RoomChatPermissions {
  const permissions = readRoomChatPermissions(value);
  if (!permissions) throw new Error('The room service returned an unexpected response.');
  return permissions;
}

export async function getDesktopRoomChatPermissions(roomId: string): Promise<RoomChatPermissions> {
  return readResponse(await invoke<unknown>('desktop_get_room_chat_permissions', { roomId }));
}

export async function setDesktopRoomChatPermissions(roomId: string, chatEnabled: boolean): Promise<RoomChatPermissions> {
  const result = readResponse(await invoke<unknown>('desktop_set_room_chat_permissions', { roomId, chatEnabled }));
  if (result.chatEnabled !== chatEnabled || !result.canManage) throw new Error('The room service returned an unexpected response.');
  return result;
}
