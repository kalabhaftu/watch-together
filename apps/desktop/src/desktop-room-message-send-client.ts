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
  replyToMessageId,
}: {
  roomId: string;
  content: string;
  clientMessageId: string;
  expectedAccountId: string;
  replyToMessageId?: string | null;
}): Promise<RoomMessage> {
  const request = readRoomMessageCreateRequest({
    content,
    clientMessageId,
    expectedAccountId,
    ...(replyToMessageId ? { replyToMessageId } : {}),
  });
  if (!request) throw new Error('The queued room message is invalid.');

  const response = await invoke<unknown>('desktop_post_room_message', {
    roomId,
    content: request.content,
    clientMessageId: request.clientMessageId,
    expectedAccountId: request.expectedAccountId,
    ...(request.replyToMessageId ? { replyToMessageId: request.replyToMessageId } : {}),
  });
  const message = readRoomMessageResponse(response, roomId)?.message;
  const actualReplyToMessageId = message?.replyTo?.id ?? null;
  const expectedReplyToMessageId = request.replyToMessageId ?? null;
  if (
    !message || message.content !== request.content ||
    message.sender.userId !== request.expectedAccountId ||
    actualReplyToMessageId !== expectedReplyToMessageId
  ) {
    throw new Error('The chat service returned an unexpected message response.');
  }
  return message;
}
