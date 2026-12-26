import { invoke } from '@tauri-apps/api/core';
import {
  readDirectMessageReactionMutationResponse,
  readDirectMessageReactionResponse,
  type DirectMessageReactionEmoji,
  type DirectMessageReactionGroup,
} from '../../../packages/contracts/direct-message-reactions';

export async function listDesktopDirectMessageReactions(
  conversationId: string,
  messageIds: readonly string[],
): Promise<DirectMessageReactionGroup[]> {
  const groups: DirectMessageReactionGroup[] = [];
  for (let offset = 0; offset < messageIds.length; offset += 50) {
    const batch = messageIds.slice(offset, offset + 50);
    const result = await invoke<unknown>('desktop_list_direct_message_reactions', { conversationId, messageIds: batch });
    const response = readDirectMessageReactionResponse(result, batch);
    if (!response) throw new Error('The reaction service returned an unexpected response.');
    groups.push(...response.reactions);
  }
  return groups;
}

export async function setDesktopDirectMessageReaction(
  conversationId: string,
  messageId: string,
  emoji: DirectMessageReactionEmoji,
  active: boolean,
): Promise<void> {
  const result = await invoke<unknown>('desktop_set_direct_message_reaction', { conversationId, messageId, emoji, active });
  const response = readDirectMessageReactionMutationResponse(result);
  if (!response || response.messageId !== messageId.toLowerCase() || response.emoji !== emoji || response.active !== active) {
    throw new Error('The reaction service returned an unexpected response.');
  }
}
