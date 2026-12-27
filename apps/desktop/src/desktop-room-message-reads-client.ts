import { invoke } from '@tauri-apps/api/core';
import {
  readRoomMessageReadPosition,
  readRoomMessageReadRequest,
  readRoomMessageReceipts,
} from '../../../packages/contracts/room-message-reads';

export async function markDesktopRoomMessageRead(roomId: string, messageId: string, accountId: string) {
  const request = readRoomMessageReadRequest({ messageId, expectedAccountId: accountId });
  if (!request) throw new Error('Invalid room read position.');
  const response = await invoke<unknown>('desktop_mark_room_message_read', {
    roomId, messageId: request.messageId, expectedAccountId: request.expectedAccountId,
  });
  const position = readRoomMessageReadPosition(response);
  if (!position) throw new Error('The chat service returned an invalid read position.');
  return position;
}

export async function readDesktopRoomMessageReceipts(roomId: string, messageIds: string[], accountId: string) {
  const response = await invoke<unknown>('desktop_room_message_receipts', {
    roomId, messageIds, expectedAccountId: accountId,
  });
  const receipts = readRoomMessageReceipts(response);
  const requested = new Set(messageIds.map((id) => id.toLowerCase()));
  if (!receipts || receipts.some((receipt) => !requested.has(receipt.messageId.toLowerCase()))) {
    throw new Error('The chat service returned invalid read receipts.');
  }
  return receipts;
}
