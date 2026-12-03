import { invoke } from '@tauri-apps/api/core';
import {
  readRoomMessageEditRequest,
  readRoomMessagePageResponse,
  readRoomMessageResponse,
  type RoomMessage,
} from '../../../packages/contracts/room-messages';

export async function readDesktopRoomMessagePage(
  roomId: string,
  request: { cursor: string | null; after: string | null },
) {
  const response = await invoke<unknown>('desktop_room_messages', { roomId, ...request });
  const page = readRoomMessagePageResponse(response, roomId);
  if (!page) throw new Error('The chat service returned an invalid message page.');
  return page;
}

export async function editDesktopRoomMessage(
  roomId: string,
  messageId: string,
  content: string,
  expectedAccountId: string,
): Promise<RoomMessage> {
  const request = readRoomMessageEditRequest({ content, expectedAccountId });
  if (!request) throw new Error('Message text must contain 1–2,000 characters.');
  const response = await invoke<unknown>('desktop_edit_room_message', {
    roomId,
    messageId,
    content: request.content,
    expectedAccountId: request.expectedAccountId,
  });
  const result = readRoomMessageResponse(response, roomId)?.message;
  if (!result || result.id !== messageId.toLowerCase() || result.sender.userId !== expectedAccountId.toLowerCase()) {
    throw new Error('The chat service returned an unexpected response.');
  }
  return result;
}

export async function deleteDesktopRoomMessage(roomId: string, messageId: string): Promise<void> {
  await invoke<void>('desktop_delete_room_message', { roomId, messageId });
}

export async function refreshDesktopRoomMessageChanges(
  roomId: string,
  messageIds: readonly string[],
): Promise<RoomMessage[]> {
  const uniqueIds = [...new Set(messageIds.map((messageId) => messageId.toLowerCase()))];
  const changed: RoomMessage[] = [];
  for (let offset = 0; offset < uniqueIds.length; offset += 50) {
    const batch = uniqueIds.slice(offset, offset + 50);
    const response = await invoke<unknown>('desktop_room_message_changes', { roomId, messageIds: batch });
    const page = readRoomMessagePageResponse(response, roomId);
    if (!page || page.messages.some((message) => !batch.includes(message.id))) {
      throw new Error('The chat service returned an unexpected response.');
    }
    changed.push(...page.messages);
  }
  return changed;
}
