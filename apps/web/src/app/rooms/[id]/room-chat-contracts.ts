import {
  readRoomMessagePageResponse,
  readRoomMessageResponse,
  type RoomMessage,
  type RoomMessagePageResponse,
} from '../../../../../../packages/contracts/room-messages';

export type ChatMessage = RoomMessage;
export type ChatPage = RoomMessagePageResponse;

export function readPage(value: unknown, roomId: string): ChatPage | null {
  return readRoomMessagePageResponse(value, roomId);
}

export function readCreatedMessage(value: unknown, roomId: string): ChatMessage | null {
  return readRoomMessageResponse(value, roomId)?.message ?? null;
}
