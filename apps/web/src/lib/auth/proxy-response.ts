import { isDataSaverMode, isYouTubeControlsMode, type DataSaverMode, type YouTubeControlsMode } from '../../../../../packages/contracts/account-settings';
import { NextRequest, NextResponse } from 'next/server';
import { readAccountDeletionConflict } from '../../../../../packages/contracts/account-deletion';
import { readAccountSessionsResponse } from '../../../../../packages/contracts/account-sessions';
import { appendAuthSessionCookies } from './proxy-cookies';
import { requestPublicOrigin } from '../../app/api/proxy-http';

import { readPublicUser } from '../../../../../packages/contracts/account-viewer';
import { readDiscoveryPrivacy } from '../../../../../packages/contracts/discovery-privacy';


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
    appendAuthSessionCookies(upstream, response);
    return response;
  }

  let payload: unknown = null;
  try {
    payload = await upstream.json();
  } catch {
    if (upstream.ok) return genericFailure(502, action);
  }

  if (!upstream.ok) {
    if (action === 'register' && upstream.status === 409 && payload && typeof payload === 'object' && 'code' in payload && payload.code === 'USERNAME_UNAVAILABLE') {
      return authProxyJson({ message: 'That username is taken. Choose another.' }, 409);
    }
    if (action === 'profile' && upstream.status === 409) {
      return authProxyJson({ message: 'That username is taken. Choose another.' }, 409);
    }
    if (['login', 'verify-email', 'reset-password', 'logout'].includes(action) && upstream.status === 409) {
      return authProxyJson({ message: 'Clear or upgrade your guest account in settings before switching accounts.' }, 409);
    }
    if (action === 'guest' && request.method === 'DELETE' && upstream.status === 409 &&
        payload && typeof payload === 'object' && 'code' in payload && payload.code === 'ACCOUNT_CHANGED') {
      return authProxyJson({ message: 'Your active account changed. Reload settings and try again.' }, 409);
    }
    if ((action === 'account' || action === 'guest') && upstream.status === 409 && request.method === 'DELETE') {
      return authProxyJson(accountDeletionConflict(payload), 409);
    }
    if (action === 'guest' && upstream.status === 409) {
      const message = typeof payload === 'object' && payload !== null && 'message' in payload && typeof payload.message === 'string'
        ? payload.message
        : request.method === 'POST'
          ? 'Sign out before starting a guest account.'
          : 'Could not complete the guest account request.';
      return authProxyJson({ message }, 409);
    }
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
    return genericFailure(upstream.status, action, upstream.headers.get('retry-after'));
  }

  if (action === 'register' || action === 'resend-verification') {
    const response = authProxyJson({
      message: 'If the address can be used, an email with next steps will arrive shortly.',
      ...(action === 'register' ? { verificationUrl: safeVerificationUrl(payload, request) } : {}),
    }, upstream.status);
    appendAuthSessionCookies(upstream, response);
    return response;
  }

  if (action === 'request-password-reset') {
    const response = authProxyJson({
      message: 'If the address is associated with an account, password reset instructions will arrive shortly.',
      resetUrl: safePasswordResetUrl(payload, request),
    }, upstream.status);
    appendAuthSessionCookies(upstream, response);
    return response;
  }

  if (action === 'reset-password') {
    const response = authProxyJson({ message: 'Your password has been updated. Sign in with your new password.' }, upstream.status);
    appendAuthSessionCookies(upstream, response);
    return response;
  }

  if (action === 'request-email-change' || action === 'confirm-email-change') {
    const expected = action === 'request-email-change'
      ? 'If the request can be completed, a confirmation link will be sent to the new address.'
      : 'Email updated. Sign in with your new email.';
    if (!payload || typeof payload !== 'object' || !('message' in payload) || payload.message !== expected) {
      return genericFailure(502, action);
    }
    return authProxyJson({ message: expected }, upstream.status);
  }

  if (action === 'settings') {
    const settings = accountSettings(payload);
    if (!settings) return genericFailure(502, action);
    const response = authProxyJson({ settings }, upstream.status);
    appendAuthSessionCookies(upstream, response);
    return response;
  }

  if (action === 'discovery-privacy') {
    const discoveryPrivacy = readDiscoveryPrivacy(payload);
    return discoveryPrivacy
      ? authProxyJson({ discoveryPrivacy }, upstream.status)
      : genericFailure(502, action);
  }

  if (action === 'sessions') {
    const sessions = readAccountSessionsResponse(payload);
    if (!sessions) return genericFailure(502, action);
    const response = authProxyJson(sessions, upstream.status);
    appendAuthSessionCookies(upstream, response);
    return response;
  }

  const user = readPublicUser(payload);
  if (!user) return genericFailure(502, action);

  const response = authProxyJson({
    user,
    ...(action === 'guest' && request.method === 'PATCH'
      ? { verificationUrl: safeVerificationUrl(payload, request) }
      : {}),
  }, upstream.status);
  appendAuthSessionCookies(upstream, response);
  return response;
}

function accountDeletionConflict(value: unknown): {
  code: 'ROOMS_REQUIRE_TRANSFER' | 'ROOM_MEMBERSHIP_CHANGED';
  message: string;
  roomCount?: number;
} {
  const conflict = readAccountDeletionConflict(value);
  if (!conflict || conflict.code === 'ROOM_MEMBERSHIP_CHANGED') {
    return {
      code: 'ROOM_MEMBERSHIP_CHANGED',
      message: 'Room membership changed during deletion. Retry after room activity settles.',
    };
  }
  return {
    code: 'ROOMS_REQUIRE_TRANSFER',
    message: conflict.roomCount === undefined
      ? 'Transfer ownership of every room before deleting this account.'
      : `Transfer ownership of ${conflict.roomCount} ${conflict.roomCount === 1 ? 'room' : 'rooms'} before deleting this account.`,
    ...(conflict.roomCount === undefined ? {} : { roomCount: conflict.roomCount }),
  };
}

function validCustomStatus(value: unknown): value is string | null {
  return value === null || (
    typeof value === 'string' && value.length > 0 && value === value.trim() &&
    Array.from(value).length <= 80 && !/[\u0000-\u001f\u007f]/u.test(value)
  );
}

function validDataSaverMode(value: unknown): value is DataSaverMode {
  return isDataSaverMode(value);
}

function validYouTubeControlsMode(value: unknown): value is YouTubeControlsMode {
  return isYouTubeControlsMode(value);
}

function accountSettings(value: unknown): {
  showPresenceToFriends: boolean;
  customStatus: string | null;
  dataSaverMode: DataSaverMode;
  youtubeControlsMode: YouTubeControlsMode;
} | null {
  if (
    typeof value !== 'object' || value === null || Array.isArray(value) ||
    Object.keys(value).length !== 1 || !('settings' in value)
  ) return null;
  const settings = value.settings;
  if (
    typeof settings !== 'object' || settings === null || Array.isArray(settings) ||
    Object.keys(settings).length !== 4 ||
    !('showPresenceToFriends' in settings) || !('customStatus' in settings) ||
    !('dataSaverMode' in settings) || !('youtubeControlsMode' in settings)
  ) return null;
  if (
    typeof settings.showPresenceToFriends !== 'boolean' ||
    !validCustomStatus(settings.customStatus) ||
    !validDataSaverMode(settings.dataSaverMode) ||
    !validYouTubeControlsMode(settings.youtubeControlsMode)
  ) return null;
  return {
    showPresenceToFriends: settings.showPresenceToFriends,
    customStatus: settings.customStatus,
    dataSaverMode: settings.dataSaverMode,
    youtubeControlsMode: settings.youtubeControlsMode,
  };
}

function safeVerificationUrl(value: unknown, request: NextRequest): string | null {
  if (typeof value !== 'object' || value === null || !('verificationUrl' in value)) return null;
  if (typeof value.verificationUrl !== 'string') return null;
  const requestOrigin = requestPublicOrigin(request);
  if (!requestOrigin) return null;

  try {
    const link = new URL(value.verificationUrl, requestOrigin);
    if (
      link.origin !== requestOrigin ||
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
  const requestOrigin = requestPublicOrigin(request);
  if (!requestOrigin) return null;

  try {
    const link = new URL(value.resetUrl, requestOrigin);
    if (
      link.origin !== requestOrigin ||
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
      : action === 'guest'
        ? 'Your guest session expired. Reload and try again.'
      : action === 'request-email-change'
        ? 'Your sign-in expired or your current password is incorrect.'
      : action === 'confirm-email-change'
        ? 'This email change link is invalid or expired. Request a new link.'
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
