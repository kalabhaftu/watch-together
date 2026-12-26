import { invoke } from '@tauri-apps/api/core';
import { readRoomChatClearRequest, readRoomChatClearResponse } from '../../../packages/contracts/room-chat-clear';

export async function clearDesktopRoomChat(roomId: string, username: string | null) {
  const input = readRoomChatClearRequest({ username });
  if (!input) throw new Error('Enter a valid username.');
  const result = readRoomChatClearResponse(await invoke<unknown>('desktop_clear_room_chat', { roomId, username: input.username }));
  if (!result) throw new Error('The outcome is uncertain. Review chat before retrying.');
  return result;
}
