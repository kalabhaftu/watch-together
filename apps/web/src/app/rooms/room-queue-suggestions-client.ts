import {
  isRoomQueueSuggestionId,
  readCreateRoomQueueSuggestionRequest,
  readRoomQueueSuggestionResponse,
  readRoomQueueSuggestionsResponse,
  type CreateRoomQueueSuggestionRequest,
  type RoomQueueSuggestion,
} from '../../../../../packages/contracts/room-queue-suggestions';
import { readQueueItemResponse, type QueueItem } from '../playback-contracts';
import { roomRequest, RoomRequestError } from '../room-request';

const ALLOW_LOCALHOST = process.env.NODE_ENV === 'development';

function suggestionPath(roomId: string, suggestionId?: string): string {
  if (!isRoomQueueSuggestionId(roomId) ||
      (suggestionId !== undefined && !isRoomQueueSuggestionId(suggestionId))) {
    throw new RoomRequestError('Choose a valid room and suggestion.', 400);
  }
  const path = `/api/rooms/${roomId.toLowerCase()}/queue-suggestions`;
  return suggestionId === undefined ? path : `${path}/${suggestionId.toLowerCase()}`;
}

function unexpected(): RoomRequestError {
  return new RoomRequestError('The queue suggestions service returned an unexpected response.', 502);
}

export async function loadRoomQueueSuggestions(roomId: string): Promise<RoomQueueSuggestion[]> {
  const response = readRoomQueueSuggestionsResponse(await roomRequest(suggestionPath(roomId), 'GET'), roomId.toLowerCase(), ALLOW_LOCALHOST);
  if (!response) throw unexpected();
  return response.suggestions;
}

export async function createRoomQueueSuggestion(
  roomId: string,
  input: CreateRoomQueueSuggestionRequest,
): Promise<RoomQueueSuggestion> {
  const path = suggestionPath(roomId);
  const body = readCreateRoomQueueSuggestionRequest(input, ALLOW_LOCALHOST);
  if (!body) throw new RoomRequestError('Enter a supported video link and an optional title.', 400);
  const response = readRoomQueueSuggestionResponse(await roomRequest(path, 'POST', body), roomId.toLowerCase(), ALLOW_LOCALHOST);
  if (!response || response.suggestion.sourceUrl !== new URL(body.sourceUrl).toString() ||
      (body.title !== undefined && response.suggestion.title !== body.title)) throw unexpected();
  return response.suggestion;
}

export async function removeRoomQueueSuggestion(roomId: string, suggestionId: string): Promise<void> {
  if (!isRoomQueueSuggestionId(suggestionId)) throw new RoomRequestError('Choose a valid suggestion.', 400);
  const response = readRoomQueueSuggestionResponse(
    await roomRequest(suggestionPath(roomId, suggestionId), 'DELETE'), roomId.toLowerCase(), ALLOW_LOCALHOST,
  );
  if (!response || response.suggestion.id !== suggestionId.toLowerCase()) throw unexpected();
}

export async function approveRoomQueueSuggestion(roomId: string, suggestion: RoomQueueSuggestion): Promise<QueueItem> {
  if (!isRoomQueueSuggestionId(suggestion.id) || suggestion.roomId !== roomId.toLowerCase()) {
    throw new RoomRequestError('Choose a valid suggestion.', 400);
  }
  const response = readQueueItemResponse(
    await roomRequest(`${suggestionPath(roomId, suggestion.id)}/approve`, 'POST'), roomId.toLowerCase(),
  );
  if (!response || response.item.sourceUrl !== suggestion.sourceUrl) throw unexpected();
  return response.item;
}
