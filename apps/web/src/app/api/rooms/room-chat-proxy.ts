import { dateField, ID_PATTERN, isRecord, stringField, type ProxyValidationResult } from './room-proxy-utils';
import {
  MAX_ROOM_MESSAGE_LENGTH,
  readRoomMessageCreateRequest,
  readRoomTypingRequest,
  type RoomMessageCreateRequest,
  type RoomTypingRequest,
} from '../../../../../../packages/contracts/room-messages';

export type ChatPagination = { limit: number; cursor: string | null; after: string | null };

export type RoomChatMessage = {
  id: string;
  roomId: string;
  sequence: number;
  sender: { userId: string; username: string; displayName: string };
  content: string;
  createdAt: string;
};

export function parseChatPagination(query: URLSearchParams): ProxyValidationResult<ChatPagination> {
  const keys = [...query.keys()];
  if (keys.some((key) => key !== 'limit' && key !== 'cursor' && key !== 'after') ||
    query.getAll('limit').length > 1 || query.getAll('cursor').length > 1 || query.getAll('after').length > 1) {
    return { ok: false, message: 'Choose valid message pagination options.' };
  }
  const rawLimit = query.get('limit');
  const limit = rawLimit === null ? 50 : Number(rawLimit);
  const cursor = query.get('cursor');
  const after = query.get('after');
  if (
    (rawLimit !== null && !/^[1-9][0-9]*$/.test(rawLimit)) ||
    !Number.isSafeInteger(limit) || limit < 1 || limit > 50 ||
    (cursor !== null && !/^[A-Za-z0-9_-]{1,128}$/.test(cursor)) ||
    (after !== null && !/^[A-Za-z0-9_-]{1,128}$/.test(after)) ||
    (cursor !== null && after !== null)
  ) {
    return { ok: false, message: 'Choose valid message pagination options.' };
  }
  return { ok: true, value: { limit, cursor, after } };
}

export function parseChatSendBody(value: Record<string, unknown>): ProxyValidationResult<RoomMessageCreateRequest> {
  const request = readRoomMessageCreateRequest(value);
  if (!request) {
    return { ok: false, message: 'Message must contain 1 to 2,000 characters.' };
  }
  return { ok: true, value: request };
}

export function parseChatTypingBody(value: Record<string, unknown>): ProxyValidationResult<RoomTypingRequest> {
  const request = readRoomTypingRequest(value);
  return request
    ? { ok: true, value: request }
    : { ok: false, message: 'Typing status must be a boolean.' };
}

function readMessage(value: unknown, expectedRoomId: string): RoomChatMessage | null {
  if (!isRecord(value) || !isRecord(value.sender)) return null;
  const id = stringField(value, 'id', 36);
  const roomId = stringField(value, 'roomId', 36);
  const sequence = value.sequence;
  const userId = stringField(value.sender, 'userId', 36);
  const username = stringField(value.sender, 'username', 24);
  const displayName = stringField(value.sender, 'displayName', 50);
  const content = value.content;
  const createdAt = dateField(value, 'createdAt');
  if (
    !id || !ID_PATTERN.test(id) || roomId !== expectedRoomId ||
    typeof sequence !== 'number' || !Number.isSafeInteger(sequence) || sequence < 1 ||
    !userId || !ID_PATTERN.test(userId) ||
    !username || !displayName || typeof content !== 'string' || !content.trim() ||
    content.includes('\u0000') || Array.from(content).length > MAX_ROOM_MESSAGE_LENGTH ||
    new TextEncoder().encode(content).byteLength > MAX_ROOM_MESSAGE_LENGTH * 4 || !createdAt
  ) {
    return null;
  }
  return { id, roomId, sequence, sender: { userId, username, displayName }, content, createdAt };
}

export function readChatResponse(value: unknown, kind: 'chat-list' | 'chat-send', roomId: string): {
  message: RoomChatMessage;
} | {
  messages: RoomChatMessage[];
  nextCursor: string | null;
  latestCursor: string;
} | null {
  if (!isRecord(value)) return null;
  if (kind === 'chat-send') {
    const message = readMessage(value.message, roomId);
    return message ? { message } : null;
  }

  if (!Array.isArray(value.messages) || value.messages.length > 50) return null;
  const messages = value.messages.map((message) => readMessage(message, roomId));
  const nextCursor = value.nextCursor;
  const latestCursor = value.latestCursor;
  if (
    !messages.every((message): message is RoomChatMessage => message !== null) ||
    (nextCursor !== null && (typeof nextCursor !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(nextCursor))) ||
    typeof latestCursor !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(latestCursor)
  ) {
    return null;
  }
  return { messages, nextCursor, latestCursor };
}
