import { invoke } from '@tauri-apps/api/core';
import {
  DEFAULT_ROOM_MESSAGE_SEARCH_LIMIT,
  readRoomMessageSearchQuery,
  readRoomMessageSearchResponse,
  type RoomMessageSearchResponse,
} from '../../../packages/contracts/room-message-search';

export async function searchDesktopRoomMessages(
  roomId: string,
  query: string,
  cursor: string | null,
): Promise<RoomMessageSearchResponse> {
  const request = readRoomMessageSearchQuery({
    query,
    limit: DEFAULT_ROOM_MESSAGE_SEARCH_LIMIT,
    ...(cursor ? { cursor } : {}),
  });
  if (!request) throw new Error('Search terms or the page cursor are invalid.');

  const response = await invoke<unknown>('desktop_search_room_messages', {
    roomId,
    query: request.query,
    cursor: request.cursor ?? null,
  });
  const result = readRoomMessageSearchResponse(response, roomId);
  if (!result) throw new Error('The room chat service returned an unexpected search response.');
  return result;
}
