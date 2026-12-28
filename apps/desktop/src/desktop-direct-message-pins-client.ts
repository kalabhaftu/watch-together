import { invoke } from '@tauri-apps/api/core';
import {
  readDirectMessagePinsResponse,
  readDirectMessagePinMutationResponse,
  type DirectMessagePin,
} from '../../../packages/contracts/direct-message-pins';

export async function listDesktopDirectMessagePins(conversationId: string): Promise<DirectMessagePin[]> {
  const result = await invoke<unknown>('desktop_list_direct_message_pins', { conversationId });
  const response = readDirectMessagePinsResponse(result, conversationId);
  if (!response) throw new Error('The pinned messages service returned an unexpected response.');
  return response.pins;
}

export async function setDesktopDirectMessagePin(conversationId: string, messageId: string, pinned: boolean): Promise<void> {
  const result = await invoke<unknown>('desktop_set_direct_message_pin', { conversationId, messageId, pinned });
  const response = readDirectMessagePinMutationResponse(result);
  if (!response || response.messageId !== messageId.toLowerCase() || response.pinned !== pinned) {
    throw new Error('The pinned messages service returned an unexpected response.');
  }
}
