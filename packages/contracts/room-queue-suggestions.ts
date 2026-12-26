export type RoomQueueSuggestion = {
  id: string;
  roomId: string;
  addedByUserId: string;
  sourceUrl: string;
  title: string;
  createdAt: string;
};

export type CreateRoomQueueSuggestionRequest = { sourceUrl: string; title?: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/u;

export function isRoomQueueSuggestionId(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSourceUrl(value: unknown, allowInsecureLocalhost: boolean): value is string {
  if (typeof value !== 'string' || value.length > 2_048 || CONTROL_CHARACTERS.test(value) ||
    new TextEncoder().encode(value).byteLength > 2_048) return false;
  try {
    const url = new URL(value);
    const path = decodeURIComponent(url.pathname).toLowerCase();
    return new TextEncoder().encode(url.toString()).byteLength <= 2_048 &&
      !url.username && !url.password && !!url.hostname && !path.startsWith('/api/room-media/') &&
      (url.protocol === 'https:' || (allowInsecureLocalhost && url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname)));
  } catch {
    return false;
  }
}

function isTitle(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && !CONTROL_CHARACTERS.test(value) &&
    Array.from(value).length <= 120 && new TextEncoder().encode(value).byteLength <= 480;
}

export function readCreateRoomQueueSuggestionRequest(
  value: unknown,
  allowInsecureLocalhost = false,
): CreateRoomQueueSuggestionRequest | null {
  if (!isRecord(value) || Object.keys(value).some((key) => key !== 'sourceUrl' && key !== 'title') ||
    !isSourceUrl(value.sourceUrl, allowInsecureLocalhost) ||
    (value.title !== undefined && !isTitle(value.title))) return null;
  return { sourceUrl: new URL(value.sourceUrl).toString(), ...(typeof value.title === 'string' ? { title: value.title.trim() } : {}) };
}

export function readRoomQueueSuggestion(
  value: unknown,
  expectedRoomId: string,
  allowInsecureLocalhost = false,
): RoomQueueSuggestion | null {
  if (!isRecord(value) || Object.keys(value).length !== 6 || !isRoomQueueSuggestionId(value.id) ||
    !isRoomQueueSuggestionId(value.roomId) || value.roomId.toLowerCase() !== expectedRoomId.toLowerCase() ||
    !isRoomQueueSuggestionId(value.addedByUserId) || !isSourceUrl(value.sourceUrl, allowInsecureLocalhost) ||
    !isTitle(value.title) || typeof value.createdAt !== 'string' ||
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
