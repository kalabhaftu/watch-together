import { NextRequest, NextResponse } from 'next/server';
import { AUTH_SESSION_COOKIE_NAMES } from './proxy-request';
import { readAccountSessionsResponse } from '../../../../../packages/contracts/account-sessions';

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

type DataSaverMode = 'auto' | 'high' | 'balanced' | 'data-saver' | 'extreme';

export function authProxyJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' },
  });
}

export async function normalizeAuthUpstreamResponse(
  action: string,
  upstream: Response,
  request: NextRequest,
): Promise<NextResponse> {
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
      return authProxyJson({
        message: 'If the address can be used, an email with next steps will arrive shortly.',
      }, 202);
    }
    if (action === 'account' && upstream.status === 401) {
      const message = typeof payload === 'object' && payload !== null && 'message' in payload &&
        payload.message === 'The current password is incorrect.'
        ? 'The current password is incorrect.'
        : 'Your sign-in expired.';
      return authProxyJson({ message }, 401);
    }
    if (action === 'account' && upstream.status === 409) {
      return authProxyJson(accountDeletionConflict(payload), 409);
    }
    return genericFailure(upstream.status, action, upstream.headers.get('retry-after'));
  }

  if (action === 'register' || action === 'resend-verification') {
    const response = authProxyJson({
      message: 'If the address can be used, an email with next steps will arrive shortly.',
      ...(action === 'register' ? { verificationUrl: safeVerificationUrl(payload, request) } : {}),
    }, upstream.status);
    appendCookies(upstream, response);
    return response;
  }

  if (action === 'request-password-reset') {
    const response = authProxyJson({
      message: 'If the address is associated with an account, password reset instructions will arrive shortly.',
      resetUrl: safePasswordResetUrl(payload, request),
    }, upstream.status);
    appendCookies(upstream, response);
    return response;
  }

  if (action === 'reset-password') {
    const response = authProxyJson({ message: 'Your password has been updated. Sign in with your new password.' }, upstream.status);
    appendCookies(upstream, response);
    return response;
  }

  if (action === 'settings') {
    const settings = accountSettings(payload);
    if (!settings) return genericFailure(502, action);
    const response = authProxyJson({ settings }, upstream.status);
    appendCookies(upstream, response);
    return response;
  }

  if (action === 'sessions') {
    const sessions = readAccountSessionsResponse(payload);
    if (!sessions) return genericFailure(502, action);
    const response = authProxyJson(sessions, upstream.status);
    appendCookies(upstream, response);
    return response;
  }

  const user = publicUser(payload);
  if (!user) return genericFailure(502, action);

  const response = authProxyJson({ user }, upstream.status);
  appendCookies(upstream, response);
  return response;
}

function accountDeletionConflict(value: unknown): {
  code: 'ROOMS_REQUIRE_TRANSFER' | 'ROOM_ACTIVITY_CHANGED';
  message: string;
  roomCount?: number;
} {
  if (
    typeof value !== 'object' || value === null ||
    !('code' in value) || value.code !== 'ROOMS_REQUIRE_TRANSFER'
  ) {
    return {
      code: 'ROOM_ACTIVITY_CHANGED',
      message: 'Room membership changed during deletion. Retry after room activity settles.',
    };
  }
  const roomCount = typeof value === 'object' && value !== null && 'roomCount' in value &&
    Number.isSafeInteger(value.roomCount) && Number(value.roomCount) > 0
    ? Number(value.roomCount)
    : undefined;
  return {
    code: 'ROOMS_REQUIRE_TRANSFER',
    message: 'Transfer ownership of every room before deleting this account.',
    ...(roomCount === undefined ? {} : { roomCount }),
  };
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

function genericFailure(status: number, action: string, retryAfter: string | null = null): NextResponse {
  if (status === 401) {
    const message = action === 'me'
      ? 'You are not signed in.'
      : action === 'profile'
        ? 'Your sign-in expired.'
      : action === 'settings'
        ? 'Your sign-in expired.'
      : action === 'sessions'
        ? 'Your sign-in expired.'
      : action === 'verify-email'
        ? 'This verification link is invalid or expired.'
      : action === 'reset-password'
        ? 'This password reset link is invalid or expired.'
      : 'Email or password is incorrect.';
    return authProxyJson({ message }, 401);
  }
  if (status === 400 || status === 422 || status === 413 || status === 415) {
    return authProxyJson({ message: 'Check the information and try again.' }, status);
  }
  if (status === 409) {
    return authProxyJson({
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
  if (status === 403) return authProxyJson({ message: 'This request is not allowed.' }, 403);
  return authProxyJson({ message: 'The account service is temporarily unavailable.' }, 503);
}

function appendCookies(upstream: Response, response: NextResponse): void {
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
  if (!AUTH_SESSION_COOKIE_NAMES.has(name)) return false;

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
