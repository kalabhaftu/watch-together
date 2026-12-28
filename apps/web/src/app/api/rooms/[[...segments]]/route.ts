import { attachUpstreamRequestId } from '../../proxy-response-correlation';
import { NextRequest, NextResponse } from 'next/server';
import { buildApiUrl, isSameOriginWrite, ProxyBodyTooLargeError, proxyJson as json, readLimitedJson, readSessionCookie, requestOriginMatches, requestPublicOrigin } from '../../proxy-http';
import { hasNonEmptyBodyStream, hasUnexpectedBody } from '../../proxy-empty-body';
import { isRecord } from '../room-proxy-utils';
import { isRoomMemberRemovalSuccess, roomMemberRemovalRequestHasBody } from '../room-members-proxy';
import { isRoomInviteRevocationSuccess } from '../room-invite-management-proxy';
import { isRoomBanMutationSuccess } from '../room-bans-proxy';
import { matchRoomRoute } from '../room-route-shape';
import { matchRoomPlayActivityRoute, proxyRoomPlayActivity } from '../room-play-activity-proxy';
import { hasRoomInviteRevocationBody, hasRoomJsonBody, hasRoomLeaveBody, parseRoomRequestBody } from '../room-request-body';
import { readRoomJsonResponse } from '../room-response-body';
import { roomPasswordErrorResponse } from '../room-password-proxy';
import { playbackCompletionError } from '../playback-completion-error';
import { queueConditionalResponse } from '../queue-conditional-response';
import { forwardWatchlistCondition, watchlistConditionalHeaders, watchlistNotModified } from '../../watchlist-conditional-proxy';
import {
  parseRoomProxyQueryAfterOrigin,
  parseRoomProxyQueryBeforeOrigin,
  validateRoomProxyQueryBeforeWriteChecks,
} from '../room-request-query';
import type { RoomReactionMutation } from '../../../../../../../packages/contracts/room-reactions';
import {
  parseRoomLiveKitTokenRequest,
  parseRoomPlaybackStreamStopRequest,
  parseRoomPlaybackStreamTokenRequest,
} from '../room-livekit-proxy';
import type {
  RoomPlaybackStreamStopRequest,
  RoomPlaybackStreamTokenRequest,
} from '../../../../../../../packages/contracts/room-livekit';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ segments?: string[] }> };

export async function GET(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function POST(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

function genericError(status: number, retryAfter?: string | null) {
  const message = status === 401
    ? 'Sign in to use rooms.'
    : status === 403
      ? 'You are not allowed to make that room change.'
      : status === 404
        ? 'Room not found or no longer available.'
        : status === 409
          ? 'That room action could not be completed.'
          : status === 429
            ? 'Too many requests. Try again shortly.'
            : status === 400 || status === 422
              ? 'Check the room information and try again.'
              : 'The room service is temporarily unavailable.';
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Cookie' });
  if (status === 429 && retryAfter && /^\d{1,4}$/.test(retryAfter) && Number(retryAfter) <= 3600) {
    headers.set('Retry-After', retryAfter);
  }
  return NextResponse.json({ message }, { status: status >= 400 && status < 500 ? status : 503, headers });
}

async function proxy(request: NextRequest, context: RouteContext) {
  const { segments: routeSegments } = await context.params;
  const activityRoute = matchRoomPlayActivityRoute(request.method, routeSegments ?? []);
  if (activityRoute) return proxyRoomPlayActivity(request, activityRoute);
  const route = matchRoomRoute(request.method, routeSegments ?? []);
  if (!route) return json({ message: 'Room route not found.' }, 404);
  const earlyQuery = validateRoomProxyQueryBeforeWriteChecks(route, request.nextUrl.searchParams);
  if (!earlyQuery.ok) return json({ message: earlyQuery.message }, 400);
  if (route.kind === 'create' && !isSameOriginWrite(request)) return genericError(403);
  if (route.kind === 'watchlist-update' && !isSameOriginWrite(request)) return genericError(403);
  if (route.kind === 'chat-send' && !isSameOriginWrite(request)) return genericError(403);
  if (route.kind === 'member-remove' && !isSameOriginWrite(request)) return genericError(403);
  if ((route.kind === 'ban-create' || route.kind === 'ban-delete') && !isSameOriginWrite(request)) return genericError(403);
  if (route.kind === 'lock-update' && !isSameOriginWrite(request)) return genericError(403);
  if (route.kind === 'capacity-update' && !isSameOriginWrite(request)) return genericError(403);
  if (route.kind === 'ownership-transfer' && !isSameOriginWrite(request)) return genericError(403);
  if (route.kind === 'invite-revoke' && !isSameOriginWrite(request)) return genericError(403);
  if (route.kind === 'password-update' && !isSameOriginWrite(request)) return genericError(403);
  if (route.kind === 'favorite-update' && !isSameOriginWrite(request)) return genericError(403);
  if (route.kind === 'message-reaction-update' && !isSameOriginWrite(request)) return genericError(403);
  if ((route.kind === 'message-pin' || route.kind === 'message-unpin') && !isSameOriginWrite(request)) return genericError(403);
  if ((route.kind === 'chat-message-update' || route.kind === 'chat-message-delete') && !isSameOriginWrite(request)) return genericError(403);
  if (route.kind === 'chat-typing' && !isSameOriginWrite(request)) return genericError(403);
  if (route.kind === 'playback-complete' && !isSameOriginWrite(request)) return genericError(403);
  if (route.kind === 'livekit-token' && !isSameOriginWrite(request)) return genericError(403);
  if ((route.kind === 'playback-stream-token' || route.kind === 'playback-stream-stop') && !isSameOriginWrite(request)) {
    return genericError(403);
  }
  const beforeOriginQuery = parseRoomProxyQueryBeforeOrigin(route, request.nextUrl.searchParams);
  if (!beforeOriginQuery.ok) return json({ message: beforeOriginQuery.message }, 400);

  const origin = request.headers.get('origin');
  if (origin && !requestOriginMatches(request, origin)) return genericError(403);

  const endpoint = buildApiUrl(route.path);
  if (!endpoint) return genericError(503);
  const parsedQuery = parseRoomProxyQueryAfterOrigin(
    route,
    request.nextUrl.searchParams,
    beforeOriginQuery.value.reactionMessageIds,
  );
  if (!parsedQuery.ok) return json({ message: parsedQuery.message }, 400);
  for (const [name, value] of parsedQuery.value.upstreamParameters) endpoint.searchParams.set(name, value);

  const headers = new Headers({ accept: 'application/json' });
  if (route.kind === 'watchlist-list') forwardWatchlistCondition(request, headers);
  if (origin) headers.set('origin', origin);
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);

  let body: string | undefined;
  let ownershipTargetId: string | undefined;
  let favoriteExpected: boolean | undefined;
  let reactionExpected: RoomReactionMutation | undefined;
  let playbackStreamTokenRequest: RoomPlaybackStreamTokenRequest | undefined;
  let playbackStreamStopRequest: RoomPlaybackStreamStopRequest | undefined;
  if (route.kind === 'livekit-token') {
    let value: unknown;
    try {
      value = await readLimitedJson(request, 1_024);
    } catch (error) {
      if (error instanceof ProxyBodyTooLargeError) return genericError(413);
      return json({ message: 'Send an empty JSON object to request voice access.' }, 400);
    }
    const parsedBody = parseRoomLiveKitTokenRequest(value);
    if (!parsedBody.ok) return json({ message: parsedBody.message }, 400);
    body = JSON.stringify(parsedBody.value);
    headers.set('content-type', 'application/json');
  } else if (route.kind === 'playback-stream-token') {
    let value: unknown;
    try {
      value = await readLimitedJson(request, 1_024);
    } catch (error) {
      if (error instanceof ProxyBodyTooLargeError) return genericError(413);
      return json({ message: 'Send valid playback stream information as JSON.' }, 400);
    }
    const parsedBody = parseRoomPlaybackStreamTokenRequest(value);
    if (!parsedBody.ok) return json({ message: parsedBody.message }, 400);
    playbackStreamTokenRequest = parsedBody.value;
    body = JSON.stringify(parsedBody.value);
    headers.set('content-type', 'application/json');
  } else if (route.kind === 'playback-stream-stop') {
    let value: unknown;
    try {
      value = await readLimitedJson(request, 1_024);
    } catch (error) {
      if (error instanceof ProxyBodyTooLargeError) return genericError(413);
      return json({ message: 'Send valid playback stream information as JSON.' }, 400);
    }
    const parsedBody = parseRoomPlaybackStreamStopRequest(value);
    if (!parsedBody.ok) return json({ message: parsedBody.message }, 400);
    playbackStreamStopRequest = parsedBody.value;
    body = JSON.stringify(parsedBody.value);
    headers.set('content-type', 'application/json');
  } else if (hasRoomJsonBody(route)) {
    let value: unknown;
    try {
      value = await readLimitedJson(request);
    } catch (error) {
      if (error instanceof ProxyBodyTooLargeError) return genericError(413);
      return json({ message: 'Send valid room information as JSON.' }, 400);
    }
    if (!isRecord(value)) return json({ message: 'Send valid room information as JSON.' }, 400);
    const parsedBody = parseRoomRequestBody(route, value);
    if (!parsedBody.ok) return json({ message: parsedBody.message }, 400);
    if (route.kind === 'ownership-transfer' && typeof value.userId === 'string') {
      ownershipTargetId = value.userId.toLowerCase();
    }
    if (route.kind === 'favorite-update' && typeof value.favorite === 'boolean') {
      favoriteExpected = value.favorite;
    }
    if (route.kind === 'message-reaction-update') {
      reactionExpected = parsedBody.value as RoomReactionMutation;
    }
    body = JSON.stringify(parsedBody.value);
    headers.set('content-type', 'application/json');
  } else if (route.kind === 'leave' || route.kind === 'watchlist-remove' || route.kind === 'member-remove' || route.kind === 'invite-revoke' || route.kind === 'ban-create' || route.kind === 'ban-delete' || route.kind === 'chat-message-delete' || route.kind === 'message-pin' || route.kind === 'message-unpin') {
    const contentType = request.headers.get('content-type');
    const hasBody = route.kind === 'leave'
      ? await hasRoomLeaveBody(request)
      : route.kind === 'invite-revoke'
        ? await hasRoomInviteRevocationBody(request)
      : route.kind === 'member-remove'
        ? roomMemberRemovalRequestHasBody(contentType, contentType === null && await hasNonEmptyBodyStream(request))
        : await hasUnexpectedBody(request);
    if (hasBody) return json({ message: 'This room action does not accept a request body.' }, 415);
  } else if (request.method !== 'GET') {
    return json({ message: 'Send valid room information as JSON.' }, 415);
  }

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: request.method,
      headers,
      body,
      cache: 'no-store',
      redirect: 'manual',
      signal: route.kind === 'playback-events' ? request.signal : AbortSignal.timeout(10_000),
    });
  } catch {
    return genericError(503);
  }

  const response = await (async () => {
    if (route.kind === 'watchlist-list') {
      const unchanged = watchlistNotModified(request, upstream);
      if (unchanged) return unchanged;
    }
    if (
      (route.kind === 'leave' && upstream.status === 204) ||
      (route.kind === 'chat-typing' && upstream.status === 204) ||
      (route.kind === 'chat-message-delete' && upstream.status === 204) ||
      (route.kind === 'member-remove' && isRoomMemberRemovalSuccess(upstream.status)) ||
      (route.kind === 'invite-revoke' && isRoomInviteRevocationSuccess(upstream.status)) ||
      ((route.kind === 'ban-create' || route.kind === 'ban-delete') && isRoomBanMutationSuccess(upstream.status))
    ) {
      return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } });
    }
    if (route.kind === 'member-remove') {
      await upstream.body?.cancel().catch(() => undefined);
      return genericError(upstream.ok ? 502 : upstream.status, upstream.headers.get('retry-after'));
    }
    if (route.kind === 'playback-events') {
      const contentType = upstream.headers.get('content-type')?.toLowerCase() ?? '';
      if (!upstream.ok || !contentType.startsWith('text/event-stream') || !upstream.body) {
        await upstream.body?.cancel().catch(() => undefined);
        return genericError(upstream.ok ? 502 : upstream.status, upstream.headers.get('retry-after'));
      }
      return new NextResponse(upstream.body, {
        status: upstream.status,
        headers: {
          'Cache-Control': 'no-cache, no-transform',
          'Content-Type': 'text/event-stream; charset=utf-8',
          'X-Accel-Buffering': 'no',
          Vary: 'Cookie',
        },
      });
    }
    if (!upstream.ok) {
      if (route.kind === 'playback-complete') {
        const completionError = await playbackCompletionError(upstream);
        if (completionError) return completionError;
      }
      if (route.kind === 'join') {
        const passwordError = await roomPasswordErrorResponse(upstream);
        if (passwordError) return passwordError;
      }
      return genericError(upstream.status, upstream.headers.get('retry-after'));
    }

    let payload: unknown;
    try {
      payload = await upstream.json();
    } catch {
      return genericError(502);
    }

    const requestOrigin = requestPublicOrigin(request);
    if (!requestOrigin) return genericError(502);
    const normalizedPayload = readRoomJsonResponse(
      route,
      payload,
      requestOrigin,
      ownershipTargetId,
      parsedQuery.value.responseMetadata.activityPagination,
      favoriteExpected,
      parsedQuery.value.responseMetadata.reactionMessageIds,
      reactionExpected,
      parsedQuery.value.responseMetadata.banPagination,
      parsedQuery.value.responseMetadata.chatMessageIds,
      playbackStreamTokenRequest,
      playbackStreamStopRequest,
    );
    if (!normalizedPayload) return genericError(502);
    if (route.kind === 'queue') return queueConditionalResponse(request, normalizedPayload, upstream.status);
    if (route.kind === 'watchlist-list') return json(normalizedPayload, upstream.status, watchlistConditionalHeaders(upstream));
    return json(normalizedPayload, upstream.status);
  })();
  return attachUpstreamRequestId(upstream, response);
}
