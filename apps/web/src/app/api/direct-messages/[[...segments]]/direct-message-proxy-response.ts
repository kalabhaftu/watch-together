import { NextResponse } from 'next/server';
import {
  readConversationFromResponse,
  readConversationList,
  readCreatedMessage,
  readDirectMessageChangesResponse,
  readMessagePage,
} from '../../../../../../../packages/contracts/direct-messages';
import { readDirectMessageSearchResponse } from '../../../../../../../packages/contracts/direct-message-search';
import {
  readDirectMessageReactionResponse,
  readDirectMessageReactionMutationResponse,
} from '../../../../../../../packages/contracts/direct-message-reactions';
import type { DirectMessageRoute } from './direct-message-proxy-input';
import { readDirectMessagePinsResponse, readDirectMessagePinMutationResponse } from '../../../../../../../packages/contracts/direct-message-pins';

type JsonDirectMessageRoute = Exclude<DirectMessageRoute, { kind: 'account-events' | 'conversation-events' }>;

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } });
}

export function errorResponse(status: number, retryAfter?: string | null, code?: string | null) {
  const knownConflict = status === 409 && (
    code === 'DIRECT_MESSAGE_ACCOUNT_CHANGED' || code === 'DIRECT_MESSAGE_IDEMPOTENCY_CONFLICT'
  ) ? code : null;
  const message = knownConflict === 'DIRECT_MESSAGE_ACCOUNT_CHANGED'
    ? 'The signed-in account changed. Sign in to the account that started this request and try again.'
    : knownConflict === 'DIRECT_MESSAGE_IDEMPOTENCY_CONFLICT'
      ? 'This retry did not match the original message. Check the conversation before removing or resending it.'
      : status === 401
    ? 'Sign in to use direct messages.'
    : status === 403
      ? 'You cannot start a conversation with that person.'
      : status === 404
        ? 'This conversation is no longer available.'
        : status === 409
          ? 'The conversation could not be opened.'
          : status === 429
            ? 'Too many messages. Try again shortly.'
            : status === 400 || status === 413 || status === 415 || status === 422
              ? 'Check the message and try again.'
              : 'The messages service is temporarily unavailable.';
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Cookie' });
  if (status === 429 && retryAfter && /^\d{1,4}$/.test(retryAfter) && Number(retryAfter) <= 3600) {
    headers.set('Retry-After', retryAfter);
  }
  return NextResponse.json({ message, ...(knownConflict ? { code: knownConflict } : {}) }, { status: status >= 400 && status < 500 ? status : 503, headers });
}

export function shapeUpstreamResponse(route: JsonDirectMessageRoute, payload: unknown, status: number) {
  if (route.kind === 'pin-list') {
    const result = readDirectMessagePinsResponse(payload, route.conversationId);
    return result ? json(result, status) : errorResponse(502);
  }
  if (route.kind === 'pin-update') {
    const result = readDirectMessagePinMutationResponse(payload);
    return result?.messageId === route.messageId && result.pinned === route.pinned ? json(result, status) : errorResponse(502);
  }
  if (route.kind === 'reaction-list') {
    const result = readDirectMessageReactionResponse(payload, route.query.get('messageIds')?.split(',') ?? []);
    return result ? json(result, status) : errorResponse(502);
  }
  if (route.kind === 'reaction-update') {
    const result = readDirectMessageReactionMutationResponse(payload);
    return result?.messageId === route.messageId ? json(result, status) : errorResponse(502);
  }
  if (route.kind === 'conversation-list') {
    const conversations = readConversationList(payload);
    return conversations ? json({ conversations }, status) : errorResponse(502);
  }
  if (route.kind === 'conversation-create') {
    const conversation = readConversationFromResponse(payload);
    return conversation ? json({ conversation }, status) : errorResponse(502);
  }
  if (route.kind === 'message-list') {
    const limit = Number(route.query.get('limit'));
    const page = readMessagePage(payload, route.conversationId, limit);
    return page ? json(page, status) : errorResponse(502);
  }
  if (route.kind === 'message-search') {
    const limit = Number(route.query.get('limit'));
    const page = readDirectMessageSearchResponse(payload, route.conversationId);
    return page && page.messages.length <= limit ? json(page, status) : errorResponse(502);
  }
  if (route.kind === 'message-change-list') {
    const page = readDirectMessageChangesResponse(payload, route.conversationId);
    const requestedIds = new Set(route.query.get('ids')?.split(',') ?? []);
    return page && page.messages.length <= requestedIds.size &&
      page.messages.every((message) => requestedIds.has(message.id.toLowerCase()))
      ? json(page, status)
      : errorResponse(502);
  }
  if (route.kind === 'message-delete') return errorResponse(502);
  const message = readCreatedMessage(payload, route.conversationId);
  return message ? json({ message }, status) : errorResponse(502);
}
