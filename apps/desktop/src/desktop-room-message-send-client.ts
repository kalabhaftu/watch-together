import { invoke } from '@tauri-apps/api/core';
import {
  readRoomMessageCreateRequest,
  readRoomMessageResponse,
  type RoomMessage,
} from '../../../packages/contracts/room-messages';
import type { MessageAttachment } from '../../../packages/contracts/message-attachments';

export async function postDesktopRoomMessage({
  roomId,
  content,
  clientMessageId,
  expectedAccountId,
  replyToMessageId,
  attachments = [],
}: {
  roomId: string;
  content: string;
  clientMessageId: string;
  expectedAccountId: string;
  replyToMessageId?: string | null;
  attachments?: readonly MessageAttachment[];
}): Promise<RoomMessage> {
  const request = readRoomMessageCreateRequest({
    content,
    clientMessageId,
    expectedAccountId,
    attachmentIds: attachments.map((attachment) => attachment.id),
    ...(replyToMessageId ? { replyToMessageId } : {}),
  });
  if (!request) throw new Error('The queued room message is invalid.');

  const response = await invoke<unknown>('desktop_post_room_message', {
    roomId,
    content: request.content,
    clientMessageId: request.clientMessageId,
    expectedAccountId: request.expectedAccountId,
    attachmentIds: request.attachmentIds ?? [],
    ...(request.replyToMessageId ? { replyToMessageId: request.replyToMessageId } : {}),
  });
  const message = readRoomMessageResponse(response, roomId)?.message;
  const actualReplyToMessageId = message?.replyTo?.id ?? null;
  const expectedReplyToMessageId = request.replyToMessageId ?? null;
  if (
    !message || message.content !== request.content ||
    message.sender.userId !== request.expectedAccountId ||
    message.attachments.map((attachment) => attachment.id).join(',') !== (request.attachmentIds ?? []).join(',') ||
    actualReplyToMessageId !== expectedReplyToMessageId
  ) {
    throw new Error('The chat service returned an unexpected message response.');
  }
  return message;
}
