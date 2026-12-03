import { NextResponse } from 'next/server';
import {
  readConversationFromResponse,
  readConversationList,
  readCreatedMessage,
  readMessagePage,
} from '../../../../../../../packages/contracts/direct-messages';
import { readDirectMessageSearchResponse } from '../../../../../../../packages/contracts/direct-message-search';
import type { DirectMessageRoute } from './direct-message-proxy-input';

type JsonDirectMessageRoute = Exclude<DirectMessageRoute, { kind: 'account-events' | 'conversation-events' }>;

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } });
}

export function errorResponse(status: number, retryAfter?: string | null, code?: string | null) {
  const knownConflict = status === 409 && (
    code === 'DIRECT_MESSAGE_ACCOUNT_CHANGED' || code === 'DIRECT_MESSAGE_IDEMPOTENCY_CONFLICT'
  ) ? code : null;
  const message = knownConflict === 'DIRECT_MESSAGE_ACCOUNT_CHANGED'
    ? 'This message was queued for a different account. Sign in to the matching account before retrying.'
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
  const message = readCreatedMessage(payload, route.conversationId);
  return message ? json({ message }, status) : errorResponse(502);
}
