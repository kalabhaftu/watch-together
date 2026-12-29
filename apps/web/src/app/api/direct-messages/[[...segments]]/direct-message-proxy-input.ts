import type { NextRequest } from 'next/server';
import {
  isDirectMessageCursor,
  isDirectMessageUserId,
  readDirectMessageCreateRequest,
  readDirectMessageEditRequest,
  readDirectMessageTypingRequest,
} from '../../../../../../../packages/contracts/direct-messages';
import { readDirectMessageSearchQuery } from '../../../../../../../packages/contracts/direct-message-search';
import { isDirectMessageReactionMessageId, readDirectMessageReactionMutation } from '../../../../../../../packages/contracts/direct-message-reactions';

const SESSION_COOKIE_NAMES = new Set(['watch_session', '__Host-watch_session']);
const MAX_BODY_BYTES = 16 * 1024;

export type DirectMessageRoute =
  | { kind: 'conversation-list'; path: '/direct-messages/conversations' }
  | { kind: 'conversation-create'; path: '/direct-messages/conversations' }
  | { kind: 'message-list'; path: string; conversationId: string; query: URLSearchParams }
  | { kind: 'message-search'; path: string; conversationId: string; query: URLSearchParams }
  | { kind: 'message-change-list'; path: string; conversationId: string; query: URLSearchParams }
  | { kind: 'message-create'; path: string; conversationId: string }
  | { kind: 'message-edit'; path: string; conversationId: string; messageId: string }
  | { kind: 'message-delete'; path: string; conversationId: string; messageId: string }
  | { kind: 'reaction-list'; path: string; conversationId: string; query: URLSearchParams }
  | { kind: 'reaction-update'; path: string; conversationId: string; messageId: string }
  | { kind: 'pin-list'; path: string; conversationId: string }
  | { kind: 'pin-update'; path: string; conversationId: string; messageId: string; pinned: boolean }
  | { kind: 'typing-update'; path: string; conversationId: string }
  | { kind: 'account-events'; path: '/direct-messages/events' }
  | { kind: 'conversation-events'; path: string; conversationId: string };

export type RouteContext = { params: Promise<{ segments?: string[] }> };

export class InvalidBodyError extends Error {}
export class BodyTooLargeError extends Error {}

export type ProxyBodyResult =
  | { ok: true; body: string }
  | { ok: false; message: string };

export function routeShape(method: string, segments: string[], request: NextRequest): DirectMessageRoute | null {
  const query = request.nextUrl.searchParams;
  if (segments[0] === 'conversations' && isDirectMessageUserId(segments[1] ?? '') &&
    segments[2] === 'pins' && query.size === 0) {
    const conversationId = segments[1]!.toLowerCase();
    const path = `/direct-messages/conversations/${conversationId}/pins`;
    if (segments.length === 3 && method === 'GET') return { kind: 'pin-list', path, conversationId };
    if (segments.length === 4 && isDirectMessageUserId(segments[3] ?? '') && (method === 'POST' || method === 'DELETE')) {
      const messageId = segments[3]!.toLowerCase();
      return { kind: 'pin-update', path: `${path}/${messageId}`, conversationId, messageId, pinned: method === 'POST' };
    }
  }
  if (segments.length === 1 && segments[0] === 'events' && method === 'GET' && query.size === 0) {
    return { kind: 'account-events', path: '/direct-messages/events' };
  }
  if (segments.length === 1 && segments[0] === 'conversations' && method === 'GET' && query.size === 0) {
    return { kind: 'conversation-list', path: '/direct-messages/conversations' };
  }
  if (segments.length === 1 && segments[0] === 'conversations' && method === 'POST' && query.size === 0) {
    return { kind: 'conversation-create', path: '/direct-messages/conversations' };
  }
  if (segments.length === 3 && segments[0] === 'conversations' && isDirectMessageUserId(segments[1] ?? '') &&
    (segments[2] === 'reactions' || segments[2] === 'reactions-v2') && method === 'GET') {
    if (query.size !== 1 || query.getAll('messageIds').length !== 1) return null;
    const raw = query.get('messageIds');
    if (!raw || raw.length > 1849) return null;
    const ids = raw.split(',').map((id) => id.toLowerCase());
    if (ids.length > 50 || !ids.every(isDirectMessageReactionMessageId) || new Set(ids).size !== ids.length) return null;
    const conversationId = segments[1]!.toLowerCase();
    return { kind: 'reaction-list', conversationId,
      path: `/direct-messages/conversations/${conversationId}/${segments[2]}`,
      query: new URLSearchParams({ messageIds: ids.join(',') }) };
  }
  if (segments.length === 5 && segments[0] === 'conversations' && isDirectMessageUserId(segments[1] ?? '') &&
    segments[2] === 'messages' && isDirectMessageReactionMessageId(segments[3]) && segments[4] === 'reaction' &&
    method === 'PUT' && query.size === 0) {
    const conversationId = segments[1]!.toLowerCase();
    const messageId = segments[3]!.toLowerCase();
    return { kind: 'reaction-update', conversationId, messageId,
      path: `/direct-messages/conversations/${conversationId}/messages/${messageId}/reaction` };
  }
  if (segments.length === 4 && segments[0] === 'conversations' &&
    isDirectMessageUserId(segments[1] ?? '') && segments[2] === 'messages' && segments[3] === 'search' && method === 'GET') {
    const keys = [...query.keys()];
    if (keys.some((key) => !['query', 'limit', 'cursor'].includes(key)) ||
      query.getAll('query').length !== 1 || query.getAll('limit').length > 1 || query.getAll('cursor').length > 1) return null;
    const rawLimit = query.get('limit');
    const rawCursor = query.get('cursor');
    const parsed = readDirectMessageSearchQuery({
      query: query.get('query'),
      ...(rawLimit !== null ? { limit: rawLimit } : {}),
      ...(rawCursor !== null ? { cursor: rawCursor } : {}),
    });
    if (!parsed) return null;
    const conversationId = segments[1]!.toLowerCase();
    const normalized = new URLSearchParams({ query: parsed.query, limit: String(parsed.limit) });
    if (parsed.cursor !== undefined) normalized.set('cursor', parsed.cursor);
    return {
      kind: 'message-search',
      path: `/direct-messages/conversations/${conversationId}/messages/search`,
      conversationId,
      query: normalized,
    };
  }
  if (segments.length === 3 && segments[0] === 'conversations' && isDirectMessageUserId(segments[1] ?? '') && segments[2] === 'messages') {
    const conversationId = segments[1]!.toLowerCase();
    const path = `/direct-messages/conversations/${conversationId}/messages`;
    if (method === 'POST' && query.size === 0) return { kind: 'message-create', path, conversationId };
    if (method !== 'GET') return null;
    if ([...query.keys()].some((key) => !['limit', 'cursor', 'after'].includes(key))) return null;
    const limits = query.getAll('limit');
    const cursors = query.getAll('cursor');
    const afters = query.getAll('after');
    if (limits.length !== 1 || cursors.length > 1 || afters.length > 1 || (cursors.length && afters.length)) return null;
    if (!/^(?:[1-9]|[1-4][0-9]|50)$/.test(limits[0] ?? '')) return null;
    if ((cursors[0] !== undefined && !isDirectMessageCursor(cursors[0])) ||
      (afters[0] !== undefined && !isDirectMessageCursor(afters[0]))) return null;
    const normalized = new URLSearchParams({ limit: limits[0]! });
    if (cursors[0] !== undefined) normalized.set('cursor', cursors[0]);
    if (afters[0] !== undefined) normalized.set('after', afters[0]);
    return { kind: 'message-list', path, conversationId, query: normalized };
  }
  if (segments.length === 4 && segments[0] === 'conversations' &&
    isDirectMessageUserId(segments[1] ?? '') && segments[2] === 'messages' && segments[3] === 'changes' && method === 'GET') {
    if ([...query.keys()].some((key) => key !== 'ids') || query.getAll('ids').length !== 1) return null;
    const rawIds = query.get('ids');
    if (!rawIds || rawIds.length > 1_849) return null;
    const ids = rawIds.split(',');
    const normalizedIds = ids.map((id) => id.toLowerCase());
    if (ids.length < 1 || ids.length > 50 || !ids.every(isDirectMessageUserId) ||
      new Set(normalizedIds).size !== normalizedIds.length) return null;
    const conversationId = segments[1]!.toLowerCase();
    return {
      kind: 'message-change-list',
      path: `/direct-messages/conversations/${conversationId}/messages/changes`,
      conversationId,
      query: new URLSearchParams({ ids: normalizedIds.join(',') }),
    };
  }
  if (segments.length === 4 && segments[0] === 'conversations' &&
    isDirectMessageUserId(segments[1] ?? '') && segments[2] === 'messages' && isDirectMessageUserId(segments[3] ?? '') &&
    (method === 'PATCH' || method === 'DELETE') && query.size === 0) {
    const conversationId = segments[1]!.toLowerCase();
    const messageId = segments[3]!.toLowerCase();
    const path = `/direct-messages/conversations/${conversationId}/messages/${messageId}`;
    return method === 'PATCH'
      ? { kind: 'message-edit', path, conversationId, messageId }
      : { kind: 'message-delete', path, conversationId, messageId };
  }
  if (segments.length === 3 && segments[0] === 'conversations' && isDirectMessageUserId(segments[1] ?? '')) {
    const conversationId = segments[1]!.toLowerCase();
    if (segments[2] === 'typing' && method === 'POST' && query.size === 0) {
      return { kind: 'typing-update', path: `/direct-messages/conversations/${conversationId}/typing`, conversationId };
    }
    if (segments[2] === 'events' && method === 'GET' && query.size === 0) {
      return { kind: 'conversation-events', path: `/direct-messages/conversations/${conversationId}/events`, conversationId };
    }
  }
  return null;
}

export function readSessionCookie(request: NextRequest): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  const selected = header.split(';').map((part) => part.trim()).filter((part) => {
    const separator = part.indexOf('=');
    return separator > 0 && SESSION_COOKIE_NAMES.has(part.slice(0, separator));
  });
  return selected.length ? selected.join('; ') : null;
}

export async function readLimitedJson(request: NextRequest): Promise<unknown> {
  if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json' || !request.body) {
    throw new InvalidBodyError();
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new BodyTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
  } catch {
    throw new InvalidBodyError();
  }
}

export function parseCreateBody(route: Extract<DirectMessageRoute, { kind: 'conversation-create' | 'message-create' }>, value: unknown): ProxyBodyResult {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { ok: false, message: 'Check the request and try again.' };
  }
  const body = value as Record<string, unknown>;
  if (route.kind === 'conversation-create') {
    if (Object.keys(body).length !== 1 || typeof body.userId !== 'string' || !isDirectMessageUserId(body.userId)) {
      return { ok: false, message: 'Choose a valid friend to message.' };
    }
    return { ok: true, body: JSON.stringify({ userId: body.userId.toLowerCase() }) };
  }

  const createRequest = readDirectMessageCreateRequest(value);
  if (!createRequest) return { ok: false, message: 'Messages must contain text or include at least one valid attachment.' };
  return { ok: true, body: JSON.stringify(createRequest) };
}

export function parseTypingBody(value: unknown): ProxyBodyResult {
  const request = readDirectMessageTypingRequest(value);
  return request
    ? { ok: true, body: JSON.stringify(request) }
    : { ok: false, message: 'Typing status must be a boolean.' };
}

export function parseEditBody(value: unknown): ProxyBodyResult {
  const request = readDirectMessageEditRequest(value);
  return request
    ? { ok: true, body: JSON.stringify(request) }
    : { ok: false, message: 'Messages must be 1 to 2,000 characters.' };
}

export function parseReactionBody(value: unknown): ProxyBodyResult {
  const request = readDirectMessageReactionMutation(value);
  return request ? { ok: true, body: JSON.stringify(request) } : { ok: false, message: 'Choose a valid reaction.' };
}
