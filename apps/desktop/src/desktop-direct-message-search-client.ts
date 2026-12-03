import { invoke } from '@tauri-apps/api/core';
import {
  DEFAULT_DIRECT_MESSAGE_SEARCH_LIMIT,
  readDirectMessageSearchQuery,
  readDirectMessageSearchResponse,
  type DirectMessageSearchResponse,
} from '../../../packages/contracts/direct-message-search';

export async function searchDesktopDirectMessages(
  conversationId: string,
  query: string,
  cursor: string | null,
): Promise<DirectMessageSearchResponse> {
  const request = readDirectMessageSearchQuery({
    query,
    limit: DEFAULT_DIRECT_MESSAGE_SEARCH_LIMIT,
    ...(cursor ? { cursor } : {}),
  });
  if (!request) throw new Error('Search terms or the page cursor are invalid.');

  const response = await invoke<unknown>('desktop_search_direct_messages', {
    conversationId,
    query: request.query,
    cursor: request.cursor ?? null,
  });
  const result = readDirectMessageSearchResponse(response, conversationId);
  if (!result) throw new Error('The messages service returned an unexpected search response.');
  return result;
}
