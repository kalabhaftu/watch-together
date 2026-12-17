import { ID_PATTERN, type ProxyValidationResult } from './room-proxy-utils';
import {
  readRoomMessageCreateRequest,
  readRoomMessagePageResponse,
  readRoomMessageResponse,
  readRoomTypingRequest,
  type RoomMessage,
  type RoomMessageCreateRequest,
  type RoomTypingRequest,
} from '../../../../../../packages/contracts/room-messages';

export type ChatPagination =
  | { limit: number; cursor: string | null; after: string | null; ids: null }
  | { limit: null; cursor: null; after: null; ids: string[] };

export type RoomChatMessage = RoomMessage;

export function parseChatPagination(query: URLSearchParams): ProxyValidationResult<ChatPagination> {
  const keys = [...query.keys()];
  const requestedIds = query.get('ids');
  if (requestedIds !== null) {
    if (keys.length !== 1 || query.getAll('ids').length !== 1 || requestedIds.length > 1_849) {
      return { ok: false, message: 'Choose valid message IDs.' };
    }
    const ids = requestedIds.split(',');
    if (
      ids.length < 1 || ids.length > 50 ||
      !ids.every((id) => ID_PATTERN.test(id)) ||
      new Set(ids.map((id) => id.toLowerCase())).size !== ids.length
    ) {
      return { ok: false, message: 'Choose up to 50 unique message IDs.' };
    }
    return { ok: true, value: { limit: null, cursor: null, after: null, ids: ids.map((id) => id.toLowerCase()) } };
  }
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
  return { ok: true, value: { limit, cursor, after, ids: null } };
}

export function parseChatSendBody(value: Record<string, unknown>): ProxyValidationResult<RoomMessageCreateRequest> {
  const request = readRoomMessageCreateRequest(value);
  if (!request) {
    return { ok: false, message: 'Message must contain text or include at least one valid attachment.' };
  }
  return { ok: true, value: request };
}

export function parseChatTypingBody(value: Record<string, unknown>): ProxyValidationResult<RoomTypingRequest> {
  const request = readRoomTypingRequest(value);
  return request
    ? { ok: true, value: request }
    : { ok: false, message: 'Typing status must be a boolean.' };
}

export function readChatResponse(
  value: unknown,
  kind: 'chat-list' | 'chat-send',
  roomId: string,
  requestedMessageIds?: readonly string[],
): unknown | null {
  if (kind === 'chat-send') {
    return readRoomMessageResponse(value, roomId);
  }
  const page = readRoomMessagePageResponse(value, roomId);
  if (!page) return null;
  if (requestedMessageIds) {
    const requested = new Set(requestedMessageIds);
    const returnedIds = page.messages.map((message) => message.id);
    if (
      page.nextCursor !== null || page.messages.length > requested.size ||
      page.messages.some((message) => !requested.has(message.id)) ||
      new Set(returnedIds).size !== returnedIds.length
    ) return null;
  }
  return page;
}
