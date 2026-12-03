import { invoke } from '@tauri-apps/api/core';
import {
  readRoomMessageCreateRequest,
  readRoomMessageResponse,
  type RoomMessage,
} from '../../../packages/contracts/room-messages';

export async function postDesktopRoomMessage({
  roomId,
  content,
  clientMessageId,
  expectedAccountId,
}: {
  roomId: string;
  content: string;
  clientMessageId: string;
  expectedAccountId: string;
}): Promise<RoomMessage> {
  const request = readRoomMessageCreateRequest({ content, clientMessageId, expectedAccountId });
  if (!request) throw new Error('The queued room message is invalid.');

  const response = await invoke<unknown>('desktop_post_room_message', {
    roomId,
    content: request.content,
    clientMessageId: request.clientMessageId,
    expectedAccountId: request.expectedAccountId,
  });
  const message = readRoomMessageResponse(response, roomId)?.message;
  if (
    !message || message.id !== request.clientMessageId || message.content !== request.content ||
    message.sender.userId !== request.expectedAccountId
  ) {
    throw new Error('The chat service returned an unexpected message response.');
  }
  return message;
}
