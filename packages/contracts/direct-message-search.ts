import {
  readDirectMessage,
  type DirectMessage,
} from './direct-messages';

export const DEFAULT_DIRECT_MESSAGE_SEARCH_LIMIT = 20;
export const MAX_DIRECT_MESSAGE_SEARCH_LIMIT = 30;
export const MAX_DIRECT_MESSAGE_SEARCH_QUERY_LENGTH = 120;

export type DirectMessageSearchQuery = {
  query: string;
  limit: number;
  cursor?: string;
};

export type DirectMessageSearchResponse = {
  messages: DirectMessage[];
  nextCursor: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCursor(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,256}$/.test(value);
}

export function readDirectMessageSearchQuery(value: unknown): DirectMessageSearchQuery | null {
  if (!isRecord(value) || Object.keys(value).some((key) => !['query', 'limit', 'cursor'].includes(key))) return null;
  if (typeof value.query !== 'string') return null;

  const query = value.query.trim();
  const queryLength = Array.from(query).length;
  if (
    queryLength < 1 || queryLength > MAX_DIRECT_MESSAGE_SEARCH_QUERY_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(query) ||
    new TextEncoder().encode(query).byteLength > MAX_DIRECT_MESSAGE_SEARCH_QUERY_LENGTH * 4
  ) return null;

  const limit = value.limit === undefined
    ? DEFAULT_DIRECT_MESSAGE_SEARCH_LIMIT
    : typeof value.limit === 'number'
      ? value.limit
      : typeof value.limit === 'string' && /^[1-9][0-9]*$/.test(value.limit)
        ? Number(value.limit)
        : Number.NaN;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_DIRECT_MESSAGE_SEARCH_LIMIT) return null;
  if (value.cursor !== undefined && !isCursor(value.cursor)) return null;

  return {
    query,
    limit,
    ...(typeof value.cursor === 'string' ? { cursor: value.cursor } : {}),
  };
}

export function readDirectMessageSearchResponse(
  value: unknown,
  conversationId: string,
): DirectMessageSearchResponse | null {
  if (!isRecord(value) || Object.keys(value).length !== 2 ||
    !Object.hasOwn(value, 'messages') || !Object.hasOwn(value, 'nextCursor') ||
    !Array.isArray(value.messages) || value.messages.length > MAX_DIRECT_MESSAGE_SEARCH_LIMIT) return null;

  const messages = value.messages.map((entry) => readDirectMessage(entry, conversationId));
  if (!messages.every((message): message is DirectMessage => message !== null && message.deletedAt === null)) return null;
  for (let index = 1; index < messages.length; index += 1) {
    if (messages[index - 1]!.sequence <= messages[index]!.sequence) return null;
  }
  if (new Set(messages.map((message) => message.id)).size !== messages.length) return null;
  if (value.nextCursor !== null && (!isCursor(value.nextCursor) || messages.length === 0)) return null;

  return { messages, nextCursor: value.nextCursor };
}
