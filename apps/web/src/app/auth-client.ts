import {
  readAccountSettings,
  type AccountSettings,
  type DataSaverMode,
  type YouTubeControlsMode,
} from '../../../../packages/contracts/account-settings';
import { clearNotificationPageCache } from './notifications/notification-page-cache';

export { readPublicUser, type PublicUser } from '../../../../packages/contracts/account-viewer';

export type AuthAction =
  | 'register'
  | 'login'
  | 'logout'
  | 'verify-email'
  | 'resend-verification'
  | 'request-password-reset'
  | 'reset-password'
  | 'request-email-change'
  | 'confirm-email-change'
  | 'profile'
  | 'settings'
  | 'discovery-privacy'
  | 'sessions'
  | 'account'
  | 'guest'
  | 'me';

export class AuthRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'AuthRequestError';
    this.status = status;
  }
}

export async function authRequest(
  action: AuthAction,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  body?: Record<string, string | boolean | null>,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`/api/auth/${action}`, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new AuthRequestError('The account service could not be reached. Try again shortly.', 0);
  }

  if (response.ok && (
    (method === 'POST' && ['login', 'register', 'logout', 'guest'].includes(action)) ||
    (method === 'DELETE' && (action === 'account' || action === 'guest'))
  )) clearNotificationPageCache(true);
  if (response.status === 401 && action === 'me') clearNotificationPageCache();

  if (response.status === 204) {
    if (!response.ok) throw new AuthRequestError('The request could not be completed.', response.status);
    return null;
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    if (response.ok) throw new AuthRequestError('The account service returned an unexpected response.', 502);
  }

  if (!response.ok) {
    const message =
      typeof payload === 'object' && payload !== null && 'message' in payload && typeof payload.message === 'string'
        ? payload.message
        : 'The request could not be completed.';
    throw new AuthRequestError(message, response.status);
  }

  return payload;
}

export { readAccountSettings };
export type { AccountSettings, DataSaverMode, YouTubeControlsMode };

export function readVerificationUrl(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || !('verificationUrl' in value)) return null;
  return typeof value.verificationUrl === 'string' ? value.verificationUrl : null;
}
