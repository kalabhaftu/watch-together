import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const SESSION_COOKIE_NAMES = new Set(['watch_session', '__Host-watch_session']);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CURSOR_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const MAX_BODY_BYTES = 16 * 1024;
const MAX_MESSAGE_CHARS = 2_000;
const MAX_MESSAGE_BYTES = 8_000;

type Peer = { id: string; username: string; displayName: string };
type MessageSummary = { id: string; senderId: string; content: string; createdAt: string; sequence: number };
type Conversation = { id: string; peer: Peer; lastMessage: MessageSummary | null };
type DirectMessage = {
  id: string;
  conversationId: string;
  sequence: number;
  sender: { userId: string; username: string; displayName: string };
  content: string;
  createdAt: string;
};

type Route =
  | { kind: 'conversation-list'; path: '/direct-messages/conversations' }
  | { kind: 'conversation-create'; path: '/direct-messages/conversations' }
  | { kind: 'message-list'; path: string; conversationId: string; query: URLSearchParams }
  | { kind: 'message-create'; path: string; conversationId: string };

type RouteContext = { params: Promise<{ segments?: string[] }> };

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } });
}

function errorResponse(status: number, retryAfter?: string | null) {
  const message = status === 401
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
  return NextResponse.json({ message }, { status: status >= 400 && status < 500 ? status : 503, headers });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function readSessionCookie(request: NextRequest): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  const selected = header.split(';').map((part) => part.trim()).filter((part) => {
    const separator = part.indexOf('=');
    return separator > 0 && SESSION_COOKIE_NAMES.has(part.slice(0, separator));
  });
  return selected.length ? selected.join('; ') : null;
}

class InvalidBodyError extends Error {}
class BodyTooLargeError extends Error {}

async function readLimitedJson(request: NextRequest): Promise<unknown> {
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
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown; }
  catch { throw new InvalidBodyError(); }
}

function validDate(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));
}

function validContent(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && !value.includes('\0') &&
    Array.from(value).length >= 1 && Array.from(value).length <= MAX_MESSAGE_CHARS &&
    new TextEncoder().encode(value).byteLength <= MAX_MESSAGE_BYTES;
}

function validPreview(value: unknown): value is string {
  return typeof value === 'string' && !value.includes('\0') && Array.from(value).length <= 240 &&
    new TextEncoder().encode(value).byteLength <= 960;
}

function readPeer(value: unknown): Peer | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'username', 'displayName'])) return null;
  const { id, username, displayName } = value;
  return typeof id === 'string' && UUID_PATTERN.test(id) &&
    typeof username === 'string' && /^[a-z0-9_]{3,24}$/.test(username) &&
    typeof displayName === 'string' && displayName.length >= 1 && displayName.length <= 50
    ? { id, username, displayName }
    : null;
}

function readMessageSummary(value: unknown): MessageSummary | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'senderId', 'content', 'createdAt', 'sequence'])) return null;
  const { id, senderId, content, createdAt, sequence } = value;
  return typeof id === 'string' && UUID_PATTERN.test(id) && typeof senderId === 'string' && UUID_PATTERN.test(senderId) &&
    validPreview(content) && validDate(createdAt) && typeof sequence === 'number' && Number.isSafeInteger(sequence) && sequence >= 1
    ? { id, senderId, content, createdAt, sequence }
    : null;
}

function readConversation(value: unknown): Conversation | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'peer', 'lastMessage'])) return null;
  const peer = readPeer(value.peer);
  const lastMessage = value.lastMessage === null ? null : readMessageSummary(value.lastMessage);
  if (typeof value.id !== 'string' || !UUID_PATTERN.test(value.id) || !peer || (value.lastMessage !== null && !lastMessage)) return null;
  return { id: value.id, peer, lastMessage };
}

function readConversationList(value: unknown) {
  if (!isRecord(value) || !hasExactKeys(value, ['conversations']) || !Array.isArray(value.conversations) || value.conversations.length > 500) return null;
  const conversations = value.conversations.map(readConversation);
  return conversations.every((entry): entry is Conversation => entry !== null) ? { conversations } : null;
}

function readConversationResult(value: unknown) {
  if (!isRecord(value) || !hasExactKeys(value, ['conversation'])) return null;
  const conversation = readConversation(value.conversation);
  return conversation ? { conversation } : null;
}

function readDirectMessage(value: unknown, expectedConversationId: string): DirectMessage | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'conversationId', 'sequence', 'sender', 'content', 'createdAt']) || !isRecord(value.sender) ||
    !hasExactKeys(value.sender, ['userId', 'username', 'displayName'])) return null;
  const sender = value.sender;
  if (
    typeof value.id !== 'string' || !UUID_PATTERN.test(value.id) || value.conversationId !== expectedConversationId ||
    typeof value.sequence !== 'number' || !Number.isSafeInteger(value.sequence) || value.sequence < 1 ||
    typeof sender.userId !== 'string' || !UUID_PATTERN.test(sender.userId) ||
    typeof sender.username !== 'string' || !/^[a-z0-9_]{3,24}$/.test(sender.username) ||
    typeof sender.displayName !== 'string' || sender.displayName.length < 1 || sender.displayName.length > 50 ||
    !validContent(value.content) || !validDate(value.createdAt)
  ) return null;
  return {
    id: value.id,
    conversationId: expectedConversationId,
    sequence: value.sequence,
    sender: { userId: sender.userId, username: sender.username, displayName: sender.displayName },
    content: value.content,
    createdAt: value.createdAt,
  };
}

function readMessagePage(value: unknown, conversationId: string, limit: number) {
  if (!isRecord(value) || !hasExactKeys(value, ['messages', 'nextCursor', 'latestCursor']) || !Array.isArray(value.messages) || value.messages.length > limit) return null;
  const messages = value.messages.map((entry) => readDirectMessage(entry, conversationId));
  if (
    !messages.every((entry): entry is DirectMessage => entry !== null) ||
    (value.nextCursor !== null && (typeof value.nextCursor !== 'string' || !CURSOR_PATTERN.test(value.nextCursor))) ||
    typeof value.latestCursor !== 'string' || !CURSOR_PATTERN.test(value.latestCursor)
  ) return null;
  return { messages, nextCursor: value.nextCursor as string | null, latestCursor: value.latestCursor };
}

function readMessageResult(value: unknown, conversationId: string) {
  if (!isRecord(value) || !hasExactKeys(value, ['message'])) return null;
  const message = readDirectMessage(value.message, conversationId);
  return message ? { message } : null;
}

function routeShape(method: string, segments: string[], request: NextRequest): Route | null {
  const query = request.nextUrl.searchParams;
  if (segments.length === 1 && segments[0] === 'conversations' && method === 'GET' && query.size === 0) {
    return { kind: 'conversation-list', path: '/direct-messages/conversations' };
  }
  if (segments.length === 1 && segments[0] === 'conversations' && method === 'POST' && query.size === 0) {
    return { kind: 'conversation-create', path: '/direct-messages/conversations' };
  }
  if (segments.length === 3 && segments[0] === 'conversations' && UUID_PATTERN.test(segments[1] ?? '') && segments[2] === 'messages') {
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
    if ((cursors[0] !== undefined && !CURSOR_PATTERN.test(cursors[0])) || (afters[0] !== undefined && !CURSOR_PATTERN.test(afters[0]))) return null;
    const normalized = new URLSearchParams({ limit: limits[0]! });
    if (cursors[0] !== undefined) normalized.set('cursor', cursors[0]);
    if (afters[0] !== undefined) normalized.set('after', afters[0]);
    return { kind: 'message-list', path, conversationId, query: normalized };
  }
  return null;
}

export async function GET(request: NextRequest, context: RouteContext) { return proxy(request, context); }
export async function POST(request: NextRequest, context: RouteContext) { return proxy(request, context); }

async function proxy(request: NextRequest, context: RouteContext) {
  const { segments: provided } = await context.params;
  const segments = provided ?? [];
  const route = routeShape(request.method, segments, request);
  if (!route) {
    const validConversationPath = segments.length === 1 && segments[0] === 'conversations';
    const validMessagesPath = segments.length === 3 && segments[0] === 'conversations' &&
      UUID_PATTERN.test(segments[1] ?? '') && segments[2] === 'messages';
    if ((validConversationPath && request.nextUrl.searchParams.size > 0) ||
      (validMessagesPath && (request.method === 'GET' || request.method === 'POST'))) {
      return json({ message: 'Check the message pagination parameters and try again.' }, 400);
    }
    return json({ message: 'Direct message route not found.' }, 404);
  }

  const origin = request.headers.get('origin');
  if (origin) {
    try { if (new URL(origin).origin !== request.nextUrl.origin) return errorResponse(403); }
    catch { return errorResponse(403); }
  }
  if (request.method === 'POST') {
    const fetchSite = request.headers.get('sec-fetch-site');
    if ((origin === null && fetchSite !== 'same-origin') || (fetchSite !== null && fetchSite !== 'same-origin')) {
      return errorResponse(403);
    }
  }

  const configuredApi = process.env.API_URL || 'http://127.0.0.1:3001';
  let endpoint: URL;
  try {
    const base = new URL(configuredApi);
    if ((base.protocol !== 'http:' && base.protocol !== 'https:') || base.username || base.password || base.search || base.hash) throw new Error('invalid API URL');
    endpoint = new URL(route.path, base);
    if (route.kind === 'message-list') {
      route.query.forEach((value, key) => endpoint.searchParams.set(key, value));
    }
  } catch { return errorResponse(503); }

  const headers = new Headers({ accept: 'application/json' });
  if (origin) headers.set('origin', origin);
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);

  let body: string | undefined;
  if (route.kind === 'conversation-create' || route.kind === 'message-create') {
    let value: unknown;
    try { value = await readLimitedJson(request); }
    catch (error) {
      const status = error instanceof BodyTooLargeError ? 413 : 400;
      return json({ message: status === 413 ? 'The request is too large.' : 'Send valid JSON.' }, status);
    }
    if (!isRecord(value)) return json({ message: 'Check the request and try again.' }, 400);
    if (route.kind === 'conversation-create') {
      if (Object.keys(value).length !== 1 || typeof value.userId !== 'string' || !UUID_PATTERN.test(value.userId)) {
        return json({ message: 'Choose a valid friend to message.' }, 400);
      }
      body = JSON.stringify({ userId: value.userId.toLowerCase() });
    } else {
      if (Object.keys(value).length !== 1 || !validContent(value.content)) {
        return json({ message: 'Messages must be 1 to 2,000 characters.' }, 400);
      }
      body = JSON.stringify({ content: value.content });
    }
    headers.set('content-type', 'application/json');
  } else if (request.body !== null) {
    return json({ message: 'This direct message request does not accept a body.' }, 415);
  }

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: request.method,
      headers,
      body,
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });
  } catch { return errorResponse(503); }
  if (!upstream.ok) return errorResponse(upstream.status, upstream.headers.get('retry-after'));

  let payload: unknown;
  try { payload = await upstream.json(); }
  catch { return errorResponse(502); }

  if (route.kind === 'conversation-list') {
    const list = readConversationList(payload);
    return list ? json(list, upstream.status) : errorResponse(502);
  }
  if (route.kind === 'conversation-create') {
    const result = readConversationResult(payload);
    return result ? json(result, upstream.status) : errorResponse(502);
  }
  if (route.kind === 'message-list') {
    const limit = Number(route.query.get('limit'));
    const page = readMessagePage(payload, route.conversationId, limit);
    return page ? json(page, upstream.status) : errorResponse(502);
  }
  const result = readMessageResult(payload, route.conversationId);
  return result ? json(result, upstream.status) : errorResponse(502);
}
