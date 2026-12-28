import { attachUpstreamRequestId } from '../proxy-response-correlation';
import { isNotificationPageEtag } from '../../../../../../packages/contracts/notification-page-etag';
import { readCallAwareNotificationPage, readCallAwareNotificationResponse } from '@/lib/direct-calls/notification-contract';
import { readNotificationEventPreference } from '../../../../../../packages/contracts/notification-event-preference';
import { readUnifiedNotificationPreferences, readUnifiedNotificationPreferencesPatch } from '../../../../../../packages/contracts/notification-unified-preferences';
import { hasUnexpectedBody } from '../proxy-empty-body';
import { NextRequest } from 'next/server';
import {
  readNotificationPage,
  readNotificationPreferences,
  readNotificationsReadAllResponse,
  readNotificationPreferencesPatch,
} from '../../notifications/notifications-contract';
import {
  buildApiUrl,
  isSameOriginWrite,
  ProxyBodyTooLargeError,
  proxyJson,
  readLimitedJson,
  readSessionCookie,
} from '../proxy-http';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type NotificationRoute =
  | { kind: 'list'; path: string }
  | { kind: 'mark-one'; path: string }
  | { kind: 'read-all'; path: string }
  | { kind: 'preferences-read'; path: string }
  | { kind: 'preferences-patch'; path: string }
  | { kind: 'event-preference'; path: string }
  | { kind: 'unified-preferences'; path: string };

function pageNumber(value: string | null): number | null {
  if (value === null || !/^[1-9]\d{0,2}$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed <= 100 ? parsed : null;
}

function hasOnlyUniqueParams(params: URLSearchParams, allowed: readonly string[]): boolean {
  for (const key of params.keys()) {
    if (!allowed.includes(key) || params.getAll(key).length !== 1) return false;
  }
  return true;
}

function routeFor(method: string, segments: string[], request: NextRequest): NotificationRoute | null {
  const params = request.nextUrl.searchParams;
  if (segments.length === 0 && method === 'GET') {
    if (!hasOnlyUniqueParams(params, ['page', 'includeScreenings', 'includeCalls', 'includeMedia', 'includeSecurity']) ||
        (params.has('includeScreenings') && params.get('includeScreenings') !== '1') ||
        (params.has('includeCalls') && params.get('includeCalls') !== '1') ||
        (params.has('includeMedia') && params.get('includeMedia') !== '1') ||
        (params.has('includeSecurity') && params.get('includeSecurity') !== '1')) return null;
    const page = pageNumber(params.get('page') ?? '1');
    return page === null ? null : {
      kind: 'list',
      path: `/notifications?page=${page}${params.has('includeScreenings') ? '&includeScreenings=1' : ''}${params.has('includeCalls') ? '&includeCalls=1' : ''}${params.has('includeMedia') ? '&includeMedia=1' : ''}${params.has('includeSecurity') ? '&includeSecurity=1' : ''}`,
    };
  }
  if (segments.length === 1 && (segments[0] === 'media-processing-preference' || segments[0] === 'account-security-preference') &&
      params.size === 0 && (method === 'GET' || method === 'PATCH')) {
    return { kind: 'event-preference', path: '/notifications/' + segments[0] };
  }
  if (segments.length === 1 && segments[0] === 'preferences') {
    if (params.size > 0) return null;
    if (method === 'GET') return { kind: 'preferences-read', path: '/notifications/preferences' };
    if (method === 'PATCH') return { kind: 'preferences-patch', path: '/notifications/preferences' };
  }
  if (segments.length === 1 && segments[0] === 'unified-preferences' && params.size === 0 &&
      (method === 'GET' || method === 'PATCH')) {
    return { kind: 'unified-preferences', path: '/notifications/unified-preferences' };
  }
  if (segments.length === 1 && segments[0] === 'read-all' && method === 'POST' &&
      hasOnlyUniqueParams(params, ['includeScreenings', 'includeCalls', 'includeMedia', 'includeSecurity']) &&
      (!params.has('includeScreenings') || params.get('includeScreenings') === '1') &&
      (!params.has('includeCalls') || params.get('includeCalls') === '1') &&
      (!params.has('includeMedia') || params.get('includeMedia') === '1') &&
      (!params.has('includeSecurity') || params.get('includeSecurity') === '1')) {
    const query = new URLSearchParams();
    if (params.has('includeScreenings')) query.set('includeScreenings', '1');
    if (params.has('includeCalls')) query.set('includeCalls', '1');
    if (params.has('includeMedia')) query.set('includeMedia', '1');
    if (params.has('includeSecurity')) query.set('includeSecurity', '1');
    return { kind: 'read-all', path: '/notifications/read-all' + (query.size ? '?' + query : '') };
  }
  if (
    segments.length === 2 && UUID_PATTERN.test(segments[0] ?? '') && segments[1] === 'read' &&
    method === 'POST' && params.size === 0
  ) {
    return { kind: 'mark-one', path: `/notifications/${segments[0]!.toLowerCase()}/read` };
  }
  return null;
}

function errorResponse(status = 503, retryAfter?: string | null) {
  const message = status === 401
    ? 'Sign in to use notifications.'
    : status === 403
      ? 'You are not allowed to change these notification settings.'
      : status === 404
        ? 'That notification is no longer available.'
        : status === 400 || status === 422
          ? 'Check the notification request and try again.'
          : status === 429
            ? 'Too many notification changes. Try again shortly.'
            : 'The notifications service is temporarily unavailable.';
  const headers = new Headers();
  if (status === 429 && retryAfter && /^\d{1,4}$/.test(retryAfter) && Number(retryAfter) <= 3_600) {
    headers.set('Retry-After', retryAfter);
  }
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503, headers);
}

export async function proxyNotifications(request: NextRequest, rawSegments: string[] | undefined) {
  const route = routeFor(request.method, rawSegments ?? [], request);
  if (!route) return proxyJson({ message: 'Notifications route not found or invalid.' }, 404);

  if (request.method !== 'GET' && !isSameOriginWrite(request)) return errorResponse(403);
  const endpoint = buildApiUrl(route.path);
  if (!endpoint) return errorResponse();

  let body: string | undefined;
  if (route.kind === 'preferences-patch' || ((route.kind === 'event-preference' || route.kind === 'unified-preferences') && request.method === 'PATCH')) {
    let value: unknown;
    try {
      value = await readLimitedJson(request, 2_048);
    } catch (cause) {
      return cause instanceof ProxyBodyTooLargeError
        ? errorResponse(413)
        : proxyJson({ message: 'Send valid notification preferences as JSON.' }, 400);
    }
    const patch = route.kind === 'event-preference' ? readNotificationEventPreference(value)
      : route.kind === 'unified-preferences' ? readUnifiedNotificationPreferencesPatch(value) : readNotificationPreferencesPatch(value);
    if (!patch) return proxyJson({ message: 'Choose at least one valid notification preference.' }, 400);
    body = JSON.stringify(patch);
  } else if (request.method !== 'GET') {
    if (await hasUnexpectedBody(request)) {
      return proxyJson({ message: 'This notification action does not accept a request body.' }, 415);
    }
  } else if (await hasUnexpectedBody(request)) {
    return proxyJson({ message: 'Notification reads do not accept a request body.' }, 415);
  }

  const headers = new Headers({ accept: 'application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
  const validator = request.headers.get('if-none-match');
  if (route.kind === 'list' && isNotificationPageEtag(validator)) headers.set('if-none-match', validator);
  const origin = request.headers.get('origin');
  if (origin) headers.set('origin', origin);
  if (body !== undefined) headers.set('content-type', 'application/json');

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: request.method,
      headers,
      body,
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return errorResponse();
  }
  const response = await (async () => {
    const etag = upstream.headers.get('etag');
    if (upstream.status === 304) {
      if (route.kind !== 'list' || !isNotificationPageEtag(etag) || etag !== validator) return errorResponse(502);
      return new Response(null, { status: 304, headers: { ETag: etag, 'Cache-Control': 'no-store', Vary: 'Cookie' } });
    }
    if (!upstream.ok) return errorResponse(upstream.status, upstream.headers.get('retry-after'));

    let payload: unknown;
    try {
      payload = await upstream.json();
    } catch {
      return errorResponse(502);
    }

    const valid = route.kind === 'list'
      ? ((route.path.includes('includeCalls=1') || route.path.includes('includeMedia=1') || route.path.includes('includeSecurity=1')) ? readCallAwareNotificationPage(payload) : readNotificationPage(payload))
      : route.kind === 'mark-one'
        ? readCallAwareNotificationResponse(payload)
        : route.kind === 'read-all'
          ? readNotificationsReadAllResponse(payload)
          : route.kind === 'event-preference' ? readNotificationEventPreference(payload)
            : route.kind === 'unified-preferences' ? readUnifiedNotificationPreferences(payload) : readNotificationPreferences(payload);
    const result = valid ? proxyJson(route.kind === 'unified-preferences' ? { preferences: valid } : valid, upstream.status) : errorResponse(502);
    if (valid && route.kind === 'list' && isNotificationPageEtag(etag)) result.headers.set('ETag', etag);
    return result;
  })();
  return attachUpstreamRequestId(upstream, response);
}
