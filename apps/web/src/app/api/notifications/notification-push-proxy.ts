import { hasUnexpectedBody } from '../proxy-empty-body';
import { NextRequest } from 'next/server';
import {
  readNotificationPushConfiguration,
  readNotificationPushMutationResult,
  readNotificationPushRegistrationStatus,
  readNotificationPushSubscription,
} from '../../../../../../packages/contracts/notification-push';
import {
  buildApiUrl,
  isSameOriginWrite,
  ProxyBodyTooLargeError,
  proxyJson,
  readLimitedJson,
  readSessionCookie,
} from '../proxy-http';

type PushRoute = {
  kind: 'configuration' | 'subscribe' | 'status' | 'unsubscribe';
  path: string;
};

function routeFor(method: string, segments: string[], request: NextRequest): PushRoute | null {
  if (request.nextUrl.searchParams.size > 0) return null;
  if (segments.length === 1 && segments[0] === 'config' && method === 'GET') {
    return { kind: 'configuration', path: '/notifications/push/config' };
  }
  if (segments.length === 1 && segments[0] === 'subscriptions' && method === 'POST') {
    return { kind: 'subscribe', path: '/notifications/push/subscriptions' };
  }
  if (segments.length === 2 && segments[0] === 'subscriptions' && segments[1] === 'status' && method === 'POST') {
    return { kind: 'status', path: '/notifications/push/subscriptions/status' };
  }
  if (segments.length === 1 && segments[0] === 'subscriptions' && method === 'DELETE') {
    return { kind: 'unsubscribe', path: '/notifications/push/subscriptions' };
  }
  return null;
}

function endpointForRemoval(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (Object.keys(body).length !== 1 || typeof body.endpoint !== 'string' || body.endpoint.length > 2_048) return null;
  try {
    const endpoint = new URL(body.endpoint);
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || (endpoint.port && endpoint.port !== '443')) {
      return null;
    }
    return endpoint.toString();
  } catch {
    return null;
  }
}

function errorResponse(status = 503, retryAfter?: string | null) {
  const message = status === 401
    ? 'Sign in to manage browser notifications.'
    : status === 403
      ? 'You are not allowed to change this browser subscription.'
      : status === 400 || status === 422
        ? 'Check the browser notification request and try again.'
        : status === 429
          ? 'Too many browser notification changes. Try again shortly.'
          : 'The browser notification service is temporarily unavailable.';
  const headers = new Headers();
  if (status === 429 && retryAfter && /^\d{1,4}$/.test(retryAfter) && Number(retryAfter) <= 3_600) {
    headers.set('Retry-After', retryAfter);
  }
  return proxyJson({ message }, status >= 400 && status < 500 ? status : 503, headers);
}

export async function proxyNotificationPush(request: NextRequest, rawSegments: string[] | undefined) {
  const route = routeFor(request.method, rawSegments ?? [], request);
  if (!route) return proxyJson({ message: 'Browser notification route not found or invalid.' }, 404);

  if (request.method !== 'GET' && !isSameOriginWrite(request)) return errorResponse(403);
  const endpoint = buildApiUrl(route.path);
  if (!endpoint) return errorResponse();

  let body: string | undefined;
  if (route.kind === 'subscribe' || route.kind === 'status' || route.kind === 'unsubscribe') {
    let value: unknown;
    try {
      value = await readLimitedJson(request, 4_096);
    } catch (cause) {
      return cause instanceof ProxyBodyTooLargeError
        ? errorResponse(413)
        : proxyJson({ message: 'Send a valid browser notification subscription as JSON.' }, 400);
    }
    if (route.kind === 'subscribe') {
      const subscription = readNotificationPushSubscription(value);
      if (!subscription) return proxyJson({ message: 'This browser subscription is invalid.' }, 400);
      body = JSON.stringify(subscription);
    } else {
      const subscriptionEndpoint = endpointForRemoval(value);
      if (!subscriptionEndpoint) return proxyJson({ message: 'This browser subscription is invalid.' }, 400);
      body = JSON.stringify({ endpoint: subscriptionEndpoint });
    }
  } else if (await hasUnexpectedBody(request)) {
    return proxyJson({ message: 'Browser notification configuration does not accept a request body.' }, 415);
  }

  const headers = new Headers({ accept: 'application/json' });
  const cookie = readSessionCookie(request);
  if (cookie) headers.set('cookie', cookie);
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
  if (!upstream.ok) return errorResponse(upstream.status, upstream.headers.get('retry-after'));

  let payload: unknown;
  try {
    payload = await upstream.json();
  } catch {
    return errorResponse(502);
  }

  const valid = route.kind === 'configuration'
    ? readNotificationPushConfiguration(payload)
    : route.kind === 'subscribe'
      ? readNotificationPushMutationResult(payload, 'saved')
      : route.kind === 'status'
        ? readNotificationPushRegistrationStatus(payload)
      : readNotificationPushMutationResult(payload, 'removed');
  return valid ? proxyJson(valid, upstream.status) : errorResponse(502);
}
