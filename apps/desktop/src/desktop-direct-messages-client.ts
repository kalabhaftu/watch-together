import { invoke } from '@tauri-apps/api/core';
import {
  readConversationFromResponse,
  readConversationList,
  readCreatedMessage,
  readDirectMessageChangesResponse,
  readDirectMessageEditRequest,
  type DirectMessage,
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

export async function editDesktopDirectMessage(
  conversationId: string,
  messageId: string,
  content: string,
  expectedAccountId: string,
): Promise<DirectMessage> {
  const request = readDirectMessageEditRequest({ content, expectedAccountId });
  if (!request) throw new Error('Message text must contain 1–2,000 characters.');
  const response = await invoke<unknown>('desktop_edit_direct_message', {
    conversationId,
    messageId,
    content: request.content,
    expectedAccountId,
  });
  const result = readCreatedMessage(response, conversationId);
  if (!result || result.id.toLowerCase() !== messageId.toLowerCase() ||
    result.sender.userId.toLowerCase() !== expectedAccountId.toLowerCase()) {
    throw new Error('The messages service returned an unexpected response.');
  }
  return result;
}

export async function deleteDesktopDirectMessage(conversationId: string, messageId: string): Promise<void> {
  await invoke<void>('desktop_delete_direct_message', { conversationId, messageId });
}

export async function refreshDesktopDirectMessageChanges(
  conversationId: string,
  messageIds: readonly string[],
): Promise<DirectMessage[]> {
  const uniqueIds = [...new Set(messageIds.map((messageId) => messageId.toLowerCase()))];
  if (uniqueIds.length === 0) return [];
  const changed: DirectMessage[] = [];
  for (let start = 0; start < uniqueIds.length; start += 50) {
    const batch = uniqueIds.slice(start, start + 50);
    const response = await invoke<unknown>('desktop_direct_message_changes', {
      conversationId,
      messageIds: batch,
    });
    const result = readDirectMessageChangesResponse(response, conversationId);
    if (!result || result.messages.some((message) => !batch.includes(message.id.toLowerCase()))) {
      throw new Error('The messages service returned an unexpected response.');
    }
    changed.push(...result.messages);
  }
  return changed;
}
