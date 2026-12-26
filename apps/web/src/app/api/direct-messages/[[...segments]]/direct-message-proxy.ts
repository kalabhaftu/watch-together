import { hasNonEmptyBodyStream } from '../../proxy-empty-body';
import type { NextRequest } from 'next/server';
import { requestOriginMatches } from '../../proxy-http';
import {
  BodyTooLargeError,
  parseCreateBody,
  parseEditBody,
  parseReactionBody,
  parseTypingBody,
  readLimitedJson,
  readSessionCookie,
  routeShape,
  type DirectMessageRoute,
  type RouteContext,
} from './direct-message-proxy-input';
import { errorResponse, json, shapeUpstreamResponse } from './direct-message-proxy-response';
import { isDirectMessageUserId } from '../../../../../../../packages/contracts/direct-messages';

export async function proxyDirectMessagesRequest(request: NextRequest, context: RouteContext) {
  const { segments: provided } = await context.params;
  const segments = provided ?? [];
  const route = routeShape(request.method, segments, request);
  if (!route) return invalidRouteResponse(request, segments);

  const origin = request.headers.get('origin');
  if (origin && !requestOriginMatches(request, origin)) return errorResponse(403);
  if (request.method === 'POST' || request.method === 'PUT' || request.method === 'PATCH' || request.method === 'DELETE') {
    const fetchSite = request.headers.get('sec-fetch-site');
    if ((origin === null && fetchSite !== 'same-origin') || (fetchSite !== null && fetchSite !== 'same-origin')) {
      return errorResponse(403);
    }
  }

  const endpoint = buildEndpoint(route);
  if (!endpoint) return errorResponse(503);

  const isEventStream = route.kind === 'account-events' || route.kind === 'conversation-events';
  const headers = new Headers({ accept: isEventStream ? 'text/event-stream' : 'application/json' });
  if (origin) headers.set('origin', origin);
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);

  let body: string | undefined;
  if (
    route.kind === 'conversation-create' ||
    route.kind === 'message-create' ||
    route.kind === 'typing-update' ||
    route.kind === 'message-edit' || route.kind === 'reaction-update'
  ) {
    let value: unknown;
    try {
      value = await readLimitedJson(request);
    } catch (error) {
      const status = error instanceof BodyTooLargeError ? 413 : 400;
      return json({ message: status === 413 ? 'The request is too large.' : 'Send valid JSON.' }, status);
    }
    const parsed =
      route.kind === 'typing-update'
        ? parseTypingBody(value)
        : route.kind === 'reaction-update'
          ? parseReactionBody(value)
        : route.kind === 'message-edit'
          ? parseEditBody(value)
          : parseCreateBody(route, value);
    if (!parsed.ok) return json({ message: parsed.message }, 400);
    body = parsed.body;
    headers.set('content-type', 'application/json');
  } else if (await hasNonEmptyBodyStream(request)) {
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
      signal: isEventStream ? request.signal : AbortSignal.timeout(10_000),
    });
  } catch {
    return errorResponse(503);
  }
  if (!upstream.ok) {
    const conflictCode =
      (route.kind === 'message-create' || route.kind === 'message-edit') && upstream.status === 409
        ? await readDirectMessageConflictCode(upstream)
        : null;
    return errorResponse(upstream.status, upstream.headers.get('retry-after'), conflictCode);
  }

  if (route.kind === 'typing-update' || route.kind === 'message-delete') {
    await upstream.body?.cancel().catch(() => undefined);
    return upstream.status === 204
      ? new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } })
      : errorResponse(502);
  }
  if (route.kind === 'account-events' || route.kind === 'conversation-events') {
    const contentType = upstream.headers.get('content-type')?.toLowerCase() ?? '';
    if (!contentType.startsWith('text/event-stream') || !upstream.body) {
      await upstream.body?.cancel().catch(() => undefined);
      return errorResponse(502);
    }
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        'Cache-Control': 'no-cache, no-transform',
        'Content-Type': 'text/event-stream; charset=utf-8',
        'X-Accel-Buffering': 'no',
        Vary: 'Cookie',
      },
    });
  }

  let payload: unknown;
  try {
    payload = await upstream.json();
  } catch {
    return errorResponse(502);
  }
  return shapeUpstreamResponse(route, payload, upstream.status);
}

async function readDirectMessageConflictCode(response: Response): Promise<string | null> {
  try {
    const payload: unknown = await response.clone().json();
    if (typeof payload !== 'object' || payload === null || !('code' in payload) || typeof payload.code !== 'string')
      return null;
    return payload.code === 'DIRECT_MESSAGE_ACCOUNT_CHANGED' || payload.code === 'DIRECT_MESSAGE_IDEMPOTENCY_CONFLICT'
      ? payload.code
      : null;
  } catch {
    return null;
  }
}

function invalidRouteResponse(request: NextRequest, segments: string[]) {
  const validConversationPath = segments.length === 1 && segments[0] === 'conversations';
  const validMessagesPath =
    segments.length === 3 &&
    segments[0] === 'conversations' &&
    isDirectMessageUserId(segments[1] ?? '') &&
    segments[2] === 'messages';
  const validSearchPath =
    segments.length === 4 &&
    segments[0] === 'conversations' &&
    isDirectMessageUserId(segments[1] ?? '') &&
    segments[2] === 'messages' &&
    segments[3] === 'search';
  const validChangesPath =
    segments.length === 4 &&
    segments[0] === 'conversations' &&
    isDirectMessageUserId(segments[1] ?? '') &&
    segments[2] === 'messages' &&
    segments[3] === 'changes';
  const validMessageMutationPath =
    segments.length === 4 &&
    segments[0] === 'conversations' &&
    isDirectMessageUserId(segments[1] ?? '') &&
    segments[2] === 'messages' &&
    isDirectMessageUserId(segments[3] ?? '');
  if (
    (validConversationPath && request.nextUrl.searchParams.size > 0) ||
    (validMessagesPath && (request.method === 'GET' || request.method === 'POST')) ||
    (validSearchPath && request.method === 'GET') ||
    (validChangesPath && request.method === 'GET') ||
    (validMessageMutationPath && (request.method === 'PATCH' || request.method === 'DELETE'))
  ) {
    return json({ message: 'Check the message search, pagination, or mutation parameters and try again.' }, 400);
  }
  return json({ message: 'Direct message route not found.' }, 404);
}

function buildEndpoint(route: DirectMessageRoute): URL | null {
  const configuredApi = process.env.API_URL || 'http://127.0.0.1:3001';
  try {
    const base = new URL(configuredApi);
    if (
      (base.protocol !== 'http:' && base.protocol !== 'https:') ||
      base.username ||
      base.password ||
      base.search ||
      base.hash
    ) {
      throw new Error('invalid API URL');
    }
    const endpoint = new URL(route.path, base);
    if (route.kind === 'message-list' || route.kind === 'message-search' || route.kind === 'message-change-list' || route.kind === 'reaction-list') {
      route.query.forEach((value, key) => endpoint.searchParams.set(key, value));
    }
    return endpoint;
  } catch {
    return null;
  }
}
