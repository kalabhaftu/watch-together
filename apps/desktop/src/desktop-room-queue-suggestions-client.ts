import { invoke } from '@tauri-apps/api/core';
import {
  readCreateRoomQueueSuggestionRequest,
  readRoomQueueSuggestionResponse,
  readRoomQueueSuggestionsResponse,
  type CreateRoomQueueSuggestionRequest,
  type RoomQueueSuggestion,
} from '../../../packages/contracts/room-queue-suggestions';
import { readQueueItemResponse } from '../../../packages/contracts/room-playback';

const ALLOW_LOCALHOST = import.meta.env.DEV;

function unexpected(): Error {
  return new Error('The queue suggestions service returned an unexpected response.');
}

export async function listDesktopRoomQueueSuggestions(roomId: string): Promise<RoomQueueSuggestion[]> {
  const result = await invoke<unknown>('desktop_list_room_queue_suggestions', { roomId });
  const response = readRoomQueueSuggestionsResponse(result, roomId, ALLOW_LOCALHOST);
  if (!response || new Set(response.suggestions.map((item) => item.id.toLowerCase())).size !== response.suggestions.length) throw unexpected();
  return response.suggestions;
}

export async function createDesktopRoomQueueSuggestion(
  roomId: string,
  input: CreateRoomQueueSuggestionRequest,
): Promise<RoomQueueSuggestion> {
  const request = readCreateRoomQueueSuggestionRequest(input, ALLOW_LOCALHOST);
  if (!request) throw new Error('Enter a valid HTTPS video link and an optional title of up to 120 characters.');
  const result = await invoke<unknown>('desktop_create_room_queue_suggestion', { roomId, ...request });
  const response = readRoomQueueSuggestionResponse(result, roomId, ALLOW_LOCALHOST);
  if (!response || response.suggestion.sourceUrl !== request.sourceUrl ||
    (request.title !== undefined && response.suggestion.title !== request.title)) throw unexpected();
  return response.suggestion;
}

export async function removeDesktopRoomQueueSuggestion(roomId: string, suggestionId: string): Promise<void> {
  const result = await invoke<unknown>('desktop_remove_room_queue_suggestion', { roomId, suggestionId });
  const response = readRoomQueueSuggestionResponse(result, roomId, ALLOW_LOCALHOST);
  if (!response || response.suggestion.id.toLowerCase() !== suggestionId.toLowerCase()) throw unexpected();
}

export async function approveDesktopRoomQueueSuggestion(roomId: string, suggestion: RoomQueueSuggestion): Promise<void> {
  const result = await invoke<unknown>('desktop_approve_room_queue_suggestion', { roomId, suggestionId: suggestion.id });
  const response = readQueueItemResponse(result, roomId, ALLOW_LOCALHOST);
  if (!response || response.item.sourceUrl !== suggestion.sourceUrl) throw unexpected();
}
