import { invoke } from '@tauri-apps/api/core';
import {
  readConversationFromResponse,
  readConversationList,
  type DirectMessageSummary,
} from '../../../packages/contracts/direct-messages';

export async function listDesktopDirectConversations(): Promise<DirectMessageSummary[]> {
  const response = await invoke<unknown>('desktop_list_direct_conversations');
  const conversations = readConversationList(response);
  if (!conversations) throw new Error('The messages service returned an unexpected response.');
  return conversations;
}

export async function openDesktopDirectConversation(userId: string): Promise<DirectMessageSummary> {
  const response = await invoke<unknown>('desktop_open_direct_conversation', { userId });
  const conversation = readConversationFromResponse(response);
  if (!conversation) throw new Error('The messages service returned an unexpected response.');
  return conversation;
}
