import { NextRequest, NextResponse } from 'next/server';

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
  me: ['GET'],
  profile: ['PATCH'],
  settings: ['GET', 'PATCH'],
};

const sessionCookieNames = new Set(['watch_session', '__Host-watch_session']);
const MAX_REQUEST_BYTES = 16 * 1024;

type PublicUser = {
  id: string;
  email: string;
  emailVerifiedAt: string | null;
  profile: {
    username: string;
    displayName: string;
    bio: string | null;
  };
};

function json(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' },
  });
}

function readSessionCookies(request: NextRequest): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;

  const selected = header
    .split(';')
    .map((part) => part.trim())
    .filter((part) => {
      const separator = part.indexOf('=');
      return separator > 0 && sessionCookieNames.has(part.slice(0, separator));
    });

  return selected.length > 0 ? selected.join('; ') : null;
}

function publicUser(value: unknown): PublicUser | null {
  if (typeof value !== 'object' || value === null || !('user' in value)) return null;
  const user = value.user;
  if (typeof user !== 'object' || user === null) return null;
  if (!('id' in user) || !('email' in user) || !('emailVerifiedAt' in user) || !('profile' in user)) {
    return null;
  }
  const profile = user.profile;
  if (typeof profile !== 'object' || profile === null) return null;
  if (!('username' in profile) || !('displayName' in profile) || !('bio' in profile)) return null;
  if (
    typeof user.id !== 'string' ||
    typeof user.email !== 'string' ||
    (typeof user.emailVerifiedAt !== 'string' && user.emailVerifiedAt !== null) ||
    typeof profile.username !== 'string' ||
    typeof profile.displayName !== 'string' ||
    (typeof profile.bio !== 'string' && profile.bio !== null)
  ) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    emailVerifiedAt: user.emailVerifiedAt,
    profile: {
      username: profile.username,
      displayName: profile.displayName,
      bio: profile.bio,
    },
  };
}

function validCustomStatus(value: unknown): value is string | null {
  return value === null || (
    typeof value === 'string' && value.length > 0 && value === value.trim() &&
    Array.from(value).length <= 80 && !/[\u0000-\u001f\u007f]/u.test(value)
  );
}

type DataSaverMode = 'auto' | 'high' | 'balanced' | 'data-saver' | 'extreme';

function validDataSaverMode(value: unknown): value is DataSaverMode {
  return value === 'auto' || value === 'high' || value === 'balanced' || value === 'data-saver' || value === 'extreme';
}

function accountSettings(value: unknown): {
  showPresenceToFriends: boolean;
  customStatus: string | null;
  dataSaverMode: DataSaverMode;
} | null {
  if (
    typeof value !== 'object' || value === null || Array.isArray(value) ||
    Object.keys(value).length !== 1 || !('settings' in value)
  ) return null;
  const settings = value.settings;
  if (
    typeof settings !== 'object' || settings === null || Array.isArray(settings) ||
    Object.keys(settings).length !== 3 ||
    !('showPresenceToFriends' in settings) || !('customStatus' in settings) || !('dataSaverMode' in settings)
  ) return null;
  if (
    typeof settings.showPresenceToFriends !== 'boolean' ||
    !validCustomStatus(settings.customStatus) ||
    !validDataSaverMode(settings.dataSaverMode)
  ) return null;
  return {
    showPresenceToFriends: settings.showPresenceToFriends,
    customStatus: settings.customStatus,
    dataSaverMode: settings.dataSaverMode,
  };
}

function safeVerificationUrl(value: unknown, request: NextRequest): string | null {
  if (typeof value !== 'object' || value === null || !('verificationUrl' in value)) return null;
  if (typeof value.verificationUrl !== 'string') return null;

  try {
    const link = new URL(value.verificationUrl, request.nextUrl.origin);
    if (
      link.origin !== request.nextUrl.origin ||
      link.pathname !== '/verify' ||
      link.search ||
      !/^#token=[A-Za-z0-9_-]{43}$/.test(link.hash)
    ) {
      return null;
    }
    return `${link.pathname}${link.hash}`;
  } catch {
    return null;
  }
}

function safePasswordResetUrl(value: unknown, request: NextRequest): string | null {
  if (typeof value !== 'object' || value === null || !('resetUrl' in value)) return null;
  if (typeof value.resetUrl !== 'string') return null;

  try {
    const link = new URL(value.resetUrl, request.nextUrl.origin);
    if (
      link.origin !== request.nextUrl.origin ||
      link.pathname !== '/reset-password' ||
      link.search ||
      !/^#token=[A-Za-z0-9_-]{43}$/.test(link.hash)
    ) {
      return null;
    }
    return `${link.pathname}${link.hash}`;
  } catch {
    return null;
  }
}

function genericFailure(status: number, action: string, retryAfter: string | null = null) {
  if (status === 401) {
    const message = action === 'me'
      ? 'You are not signed in.'
      : action === 'profile'
        ? 'Your sign-in expired.'
      : action === 'settings'
        ? 'Your sign-in expired.'
      : action === 'verify-email'
        ? 'This verification link is invalid or expired.'
        : action === 'reset-password'
          ? 'This password reset link is invalid or expired.'
        : 'Email or password is incorrect.';
    return json({ message }, 401);
  }
  if (status === 400 || status === 422 || status === 413 || status === 415) {
    return json({ message: 'Check the information and try again.' }, status);
  }
  if (status === 409) {
    return json({
      message: action === 'profile' ? 'That username is already in use.' : 'The request could not be completed.',
    }, 409);
  }
  if (status === 429) {
    const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Cookie' });
    if (retryAfter && /^\d{1,4}$/.test(retryAfter) && Number(retryAfter) <= 3600) {
      headers.set('Retry-After', retryAfter);
    }
    return NextResponse.json({ message: 'Too many attempts. Try again later.' }, { status: 429, headers });
  }
  if (status === 403) return json({ message: 'This request is not allowed.' }, 403);
  return json({ message: 'The account service is temporarily unavailable.' }, 503);
}

class RequestBodyLimitError extends Error {}
class InvalidRequestBodyError extends Error {}

async function readLimitedBody(request: NextRequest): Promise<string> {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw new RequestBodyLimitError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(body);
  } catch {
    throw new InvalidRequestBodyError();
  }
}

export async function GET(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  return proxy(request, context);
}

export async function POST(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  return proxy(request, context);
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  return proxy(request, context);
}

async function proxy(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  const methods = allowedMethods[action];
  if (!methods) return json({ message: 'Not found.' }, 404);
  if (!methods.includes(request.method)) return json({ message: 'Method not allowed.' }, 405);

  const configuredApi = process.env.API_URL || 'http://127.0.0.1:3001';
  let endpoint: URL;
  try {
    const base = new URL(configuredApi);
    if (
      (base.protocol !== 'http:' && base.protocol !== 'https:') ||
      base.username || base.password || base.search || base.hash
    ) {
      throw new Error('Invalid API URL');
    }
    endpoint = new URL(`/auth/${action}`, base);
  } catch {
    return json({ message: 'The account service is temporarily unavailable.' }, 503);
  }

  const headers = new Headers({ accept: 'application/json' });
  const origin = request.headers.get('origin');
  if (origin) {
    try {
      if (new URL(origin).origin !== request.nextUrl.origin) {
        return json({ message: 'This request is not allowed.' }, 403);
      }
      headers.set('origin', origin);
    } catch {
      return json({ message: 'This request is not allowed.' }, 403);
    }
  }
  if (action === 'me' || action === 'logout' || action === 'profile' || action === 'settings') {
    const cookie = readSessionCookies(request);
    if (cookie) headers.set('cookie', cookie);
  }

  let body: string | undefined;
  if (request.method === 'POST' || request.method === 'PATCH') {
    const emptyLogout = action === 'logout' && request.body === null;
    if (!emptyLogout) {
      const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
      if (contentType !== 'application/json') {
        return json({ message: 'Send the account information as JSON.' }, 415);
      }
      try {
        body = await readLimitedBody(request);
      } catch (error) {
        if (error instanceof RequestBodyLimitError) {
          return json({ message: 'The submitted information is too large.' }, 413);
        }
        if (error instanceof InvalidRequestBodyError) {
          return json({ message: 'Send valid UTF-8 JSON.' }, 400);
        }
        return json({ message: 'The submitted information could not be read.' }, 400);
      }
      if (action === 'settings') {
        let submitted: unknown;
        try {
          submitted = JSON.parse(body ?? '');
        } catch {
          return json({ message: 'Send valid JSON.' }, 400);
        }
        if (typeof submitted !== 'object' || submitted === null || Array.isArray(submitted)) {
          return json({ message: 'Check your account settings and try again.' }, 400);
        }
        const fields = Object.keys(submitted);
        const hasPresence = Object.hasOwn(submitted, 'showPresenceToFriends');
        const hasStatus = Object.hasOwn(submitted, 'customStatus');
        const hasDataSaverMode = Object.hasOwn(submitted, 'dataSaverMode');
        const settings = submitted as Record<string, unknown>;
        if (
          fields.length === 0 || fields.length > 3 ||
          fields.some((field) => field !== 'showPresenceToFriends' && field !== 'customStatus' && field !== 'dataSaverMode') ||
          (!hasPresence && !hasStatus && !hasDataSaverMode) ||
          (hasPresence && typeof settings.showPresenceToFriends !== 'boolean') ||
          (hasStatus && !validCustomStatus(settings.customStatus)) ||
          (hasDataSaverMode && !validDataSaverMode(settings.dataSaverMode))
        ) {
          return json({ message: 'Check your account settings and try again.' }, 400);
        }
      }
      if (action === 'request-password-reset' || action === 'reset-password') {
        let submitted: unknown;
        try {
          submitted = JSON.parse(body ?? '');
        } catch {
          return json({ message: 'Send valid JSON.' }, 400);
        }
        if (typeof submitted !== 'object' || submitted === null || Array.isArray(submitted)) {
          return json({ message: 'Check the submitted information and try again.' }, 400);
        }
        const values = submitted as Record<string, unknown>;
        const fields = Object.keys(values);
        if (action === 'request-password-reset') {
          if (
            fields.length !== 1 || fields[0] !== 'email' || typeof values.email !== 'string' ||
            values.email.length === 0 || values.email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)
          ) return json({ message: 'Enter a valid email address.' }, 400);
        } else {
          if (
            fields.length !== 2 || !Object.hasOwn(values, 'token') || !Object.hasOwn(values, 'password') ||
            typeof values.token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(values.token) ||
            typeof values.password !== 'string' || Array.from(values.password).length < 12 ||
            new TextEncoder().encode(values.password).byteLength > 1024
          ) return json({ message: 'Choose a password with at least 12 characters and try again.' }, 400);
        }
      }
      headers.set('content-type', 'application/json');
    }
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
  } catch {
    return json({ message: 'The account service could not be reached. Try again shortly.' }, 503);
  }

  if (upstream.status >= 500) return genericFailure(503, action);

  if (upstream.status === 204) {
    const response = new NextResponse(null, {
      status: 204,
      headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' },
    });
    appendCookies(upstream, response);
    return response;
  }

  let payload: unknown = null;
  try {
    payload = await upstream.json();
  } catch {
    if (upstream.ok) return genericFailure(502, action);
  }

  if (!upstream.ok) {
    if ((action === 'register' || action === 'resend-verification') && upstream.status === 409) {
      return json({
        message: 'If the address can be used, an email with next steps will arrive shortly.',
      }, 202);
    }
    return genericFailure(upstream.status, action, upstream.headers.get('retry-after'));
  }

  if (action === 'register' || action === 'resend-verification') {
    const response = json({
      message: 'If the address can be used, an email with next steps will arrive shortly.',
      ...(action === 'register' ? { verificationUrl: safeVerificationUrl(payload, request) } : {}),
    }, upstream.status);
    appendCookies(upstream, response);
    return response;
  }

  if (action === 'request-password-reset') {
    const response = json({
      message: 'If the address is associated with an account, password reset instructions will arrive shortly.',
      resetUrl: safePasswordResetUrl(payload, request),
    }, upstream.status);
    appendCookies(upstream, response);
    return response;
  }

  if (action === 'reset-password') {
    const response = json({ message: 'Your password has been updated. Sign in with your new password.' }, upstream.status);
    appendCookies(upstream, response);
    return response;
  }

  if (action === 'settings') {
    const settings = accountSettings(payload);
    if (!settings) return genericFailure(502, action);
    const response = json({ settings }, upstream.status);
    appendCookies(upstream, response);
    return response;
  }

  const user = publicUser(payload);
  if (!user) return genericFailure(502, action);

  const response = json({ user }, upstream.status);
  appendCookies(upstream, response);
  return response;
}

function appendCookies(upstream: Response, response: NextResponse) {
  const headers = upstream.headers as Headers & { getSetCookie?: () => string[] };
  const cookies = headers.getSetCookie?.() ?? (upstream.headers.get('set-cookie') ? [upstream.headers.get('set-cookie')!] : []);
  for (const cookie of cookies) {
    if (isSafeSessionCookie(cookie)) response.headers.append('set-cookie', cookie);
  }
}

function isSafeSessionCookie(cookie: string): boolean {
  const segments = cookie.split(';').map((part) => part.trim());
  const separator = segments[0]?.indexOf('=') ?? -1;
  if (separator <= 0) return false;

  const name = segments[0]!.slice(0, separator);
  if (!sessionCookieNames.has(name)) return false;

  const attributes = new Map<string, string | null>();
  for (const segment of segments.slice(1)) {
    const equals = segment.indexOf('=');
    const key = (equals < 0 ? segment : segment.slice(0, equals)).trim().toLowerCase();
    if (!key) continue;
    attributes.set(key, equals < 0 ? null : segment.slice(equals + 1).trim());
  }

  const path = attributes.get('path')?.toLowerCase();
  const sameSite = attributes.get('samesite')?.toLowerCase();
  const secure = attributes.has('secure');
  if (
    !attributes.has('httponly') ||
    path !== '/' ||
    !sameSite ||
    !['lax', 'strict'].includes(sameSite) ||
    attributes.has('domain')
  ) {
    return false;
  }

  if (name.startsWith('__Host-') && (!secure || attributes.has('domain'))) return false;
  if (process.env.NODE_ENV === 'production' && (!secure || name !== '__Host-watch_session')) return false;
  return true;
}
