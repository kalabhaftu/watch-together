import { invoke } from '@tauri-apps/api/core';
import {
  readRoomMessagePinMutationResponse,
  readRoomMessagePinsResponse,
  type RoomMessagePin,
} from '../../../packages/contracts/room-message-pins';

export async function listDesktopRoomMessagePins(roomId: string): Promise<RoomMessagePin[]> {
  const response = await invoke<unknown>('desktop_list_room_message_pins', { roomId });
  const result = readRoomMessagePinsResponse(response, roomId);
  if (!result) throw new Error('The room service returned an unexpected pinned-message response.');
  return result.pins;
}

export async function setDesktopRoomMessagePin(
  roomId: string,
  messageId: string,
  pinned: boolean,
): Promise<void> {
  const command = pinned ? 'desktop_pin_room_message' : 'desktop_unpin_room_message';
  const response = await invoke<unknown>(command, { roomId, messageId });
  if (!readRoomMessagePinMutationResponse(response, messageId, pinned)) {
    throw new Error('The room service returned an unexpected pin response.');
  }
}
