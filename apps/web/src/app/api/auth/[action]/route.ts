import { NextRequest } from 'next/server';
import { AuthProxyRequestError, readAuthProxyRequestBody, readAuthSessionCookies } from '@/lib/auth/proxy-request';
import { authProxyJson, normalizeAuthUpstreamResponse } from '@/lib/auth/proxy-response';
import { buildApiUrl, isSameOriginWrite, requestOriginMatches } from '../../proxy-http';
import { attachUpstreamRequestId } from '../../proxy-response-correlation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const allowedMethods: Record<string, readonly string[]> = {
  register: ['POST'],
  login: ['POST'],
  logout: ['POST'],
  'verify-email': ['POST'],
  'resend-verification': ['POST'],
  'request-password-reset': ['POST'],
  'reset-password': ['POST'],
  'request-email-change': ['POST'],
  'confirm-email-change': ['POST'],
  me: ['GET'],
  profile: ['PATCH'],
  settings: ['GET', 'PATCH'],
  'discovery-privacy': ['GET', 'PATCH'],
  sessions: ['GET', 'PATCH'],
  account: ['DELETE'],
  guest: ['POST', 'PATCH', 'DELETE'],
};

export async function GET(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  return proxy(request, context);
}

export async function POST(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  return proxy(request, context);
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  return proxy(request, context);
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  return proxy(request, context);
}

async function proxy(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  const methods = allowedMethods[action];
  if (!methods) return authProxyJson({ message: 'Not found.' }, 404);
  if (!methods.includes(request.method)) return authProxyJson({ message: 'Method not allowed.' }, 405);
  if (['guest', 'request-email-change', 'confirm-email-change'].includes(action) && !isSameOriginWrite(request)) {
    return authProxyJson({ message: 'This request is not allowed.' }, 403);
  }
  if (action === 'discovery-privacy' && request.method === 'PATCH' && !isSameOriginWrite(request)) {
    return authProxyJson({ message: 'This request is not allowed.' }, 403);
  }

  const upstreamAction = action === 'request-email-change' ? 'email-change/request'
    : action === 'confirm-email-change' ? 'email-change/confirm' : action;
  const endpoint = buildApiUrl('/auth/' + upstreamAction);
  if (!endpoint) return authProxyJson({ message: 'The account service is temporarily unavailable.' }, 503);

  const headers = new Headers({ accept: 'application/json' });
  const origin = request.headers.get('origin');
  if (origin) {
    if (!requestOriginMatches(request, origin)) return authProxyJson({ message: 'This request is not allowed.' }, 403);
    headers.set('origin', origin);
  }
  if (
    action === 'me' ||
    action === 'login' ||
    action === 'verify-email' ||
    action === 'reset-password' ||
    action === 'logout' ||
    action === 'profile' ||
    action === 'settings' ||
    action === 'discovery-privacy' ||
    action === 'sessions' ||
    action === 'guest' ||
    action === 'account'
    || action === 'request-email-change'
  ) {
    const cookie = readAuthSessionCookies(request);
    if (cookie) headers.set('cookie', cookie);
  }

  let body: string | undefined;
  try {
    body = await readAuthProxyRequestBody(request, action);
  } catch (error) {
    if (error instanceof AuthProxyRequestError) {
      return authProxyJson({ message: error.message }, error.status);
    }
    return authProxyJson({ message: 'The submitted information could not be read.' }, 400);
  }
  if (body !== undefined) headers.set('content-type', 'application/json');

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
  } catch {
    return authProxyJson({ message: 'The account service could not be reached. Try again shortly.' }, 503);
  }

  return attachUpstreamRequestId(upstream, await normalizeAuthUpstreamResponse(action, upstream, request));
}
