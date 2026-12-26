import {
  isExternalQueueSourceTitle,
  isExternalQueueSourceUrl,
  readExternalQueueSource,
  type ExternalQueueSource,
} from './external-queue-source';

export type RoomQueueSuggestion = {
  id: string;
  roomId: string;
  addedByUserId: string;
  sourceUrl: string;
  title: string;
  createdAt: string;
};

export type CreateRoomQueueSuggestionRequest = ExternalQueueSource;
export const readCreateRoomQueueSuggestionRequest = readExternalQueueSource;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isRoomQueueSuggestionId(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readRoomQueueSuggestion(
  value: unknown,
  expectedRoomId: string,
  allowInsecureLocalhost = false,
): RoomQueueSuggestion | null {
  if (!isRecord(value) || Object.keys(value).length !== 6 || !isRoomQueueSuggestionId(value.id) ||
    !isRoomQueueSuggestionId(value.roomId) || value.roomId.toLowerCase() !== expectedRoomId.toLowerCase() ||
    !isRoomQueueSuggestionId(value.addedByUserId) || !isExternalQueueSourceUrl(value.sourceUrl, allowInsecureLocalhost) ||
    !isExternalQueueSourceTitle(value.title) || typeof value.createdAt !== 'string' ||
    value.createdAt.length > 40 || !Number.isFinite(Date.parse(value.createdAt))) return null;
  return {
    id: value.id, roomId: value.roomId, addedByUserId: value.addedByUserId,
    sourceUrl: value.sourceUrl, title: value.title, createdAt: value.createdAt,
  };
}

export function readRoomQueueSuggestionsResponse(
  value: unknown,
  expectedRoomId: string,
  allowInsecureLocalhost = false,
): { suggestions: RoomQueueSuggestion[] } | null {
  if (!isRecord(value) || Object.keys(value).length !== 1 || !Array.isArray(value.suggestions) ||
    value.suggestions.length > 100) return null;
  const suggestions = value.suggestions.map((item: unknown) => readRoomQueueSuggestion(item, expectedRoomId, allowInsecureLocalhost));
  return suggestions.every((item): item is RoomQueueSuggestion => item !== null) ? { suggestions } : null;
}

export function readRoomQueueSuggestionResponse(
  value: unknown,
  expectedRoomId: string,
  allowInsecureLocalhost = false,
): { suggestion: RoomQueueSuggestion } | null {
  if (!isRecord(value) || Object.keys(value).length !== 1) return null;
  const suggestion = readRoomQueueSuggestion(value.suggestion, expectedRoomId, allowInsecureLocalhost);
  return suggestion ? { suggestion } : null;
}
