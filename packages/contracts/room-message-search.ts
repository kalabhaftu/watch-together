import {
  readRoomMessage,
  type RoomMessage,
} from './room-messages';

export const DEFAULT_ROOM_MESSAGE_SEARCH_LIMIT = 20;
export const MAX_ROOM_MESSAGE_SEARCH_LIMIT = 30;
export const MAX_ROOM_MESSAGE_SEARCH_QUERY_LENGTH = 120;

export type RoomMessageSearchQuery = {
  query: string;
  limit: number;
  cursor?: string;
};

export type RoomMessageSearchResponse = {
  messages: RoomMessage[];
  nextCursor: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactAllowedKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function isCursor(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,256}$/.test(value);
}

export function readRoomMessageSearchQuery(value: unknown): RoomMessageSearchQuery | null {
  if (!isRecord(value) || !hasExactAllowedKeys(value, ['query', 'limit', 'cursor'])) return null;
  if (typeof value.query !== 'string') return null;

  const query = value.query.trim();
  const queryLength = Array.from(query).length;
  if (
    queryLength < 1 || queryLength > MAX_ROOM_MESSAGE_SEARCH_QUERY_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(query) ||
    new TextEncoder().encode(query).byteLength > MAX_ROOM_MESSAGE_SEARCH_QUERY_LENGTH * 4
  ) return null;

  const rawLimit = value.limit;
  const limit = rawLimit === undefined
    ? DEFAULT_ROOM_MESSAGE_SEARCH_LIMIT
    : typeof rawLimit === 'number'
      ? rawLimit
      : typeof rawLimit === 'string' && /^[1-9][0-9]*$/.test(rawLimit)
        ? Number(rawLimit)
        : Number.NaN;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_ROOM_MESSAGE_SEARCH_LIMIT) return null;

  if (value.cursor !== undefined && !isCursor(value.cursor)) return null;
  return {
    query,
    limit,
    ...(typeof value.cursor === 'string' ? { cursor: value.cursor } : {}),
  };
}

export function readRoomMessageSearchResponse(
  value: unknown,
  expectedRoomId: string,
): RoomMessageSearchResponse | null {
  if (!isRecord(value) || Object.keys(value).length !== 2 || !Object.hasOwn(value, 'messages') ||
    !Object.hasOwn(value, 'nextCursor') || !Array.isArray(value.messages) ||
    value.messages.length > MAX_ROOM_MESSAGE_SEARCH_LIMIT) return null;

  const messages = value.messages.map((entry) => readRoomMessage(entry, expectedRoomId));
  if (!messages.every((message): message is RoomMessage => message !== null && message.deletedAt === null)) return null;
  for (let index = 1; index < messages.length; index += 1) {
    if (messages[index - 1]!.sequence <= messages[index]!.sequence) return null;
  }
  if (new Set(messages.map((message) => message.id)).size !== messages.length) return null;
  if (value.nextCursor !== null && (!isCursor(value.nextCursor) || messages.length === 0)) return null;

  return { messages, nextCursor: value.nextCursor };
}
