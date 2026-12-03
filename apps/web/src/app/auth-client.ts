import {
  readAccountSettings,
  type AccountSettings,
  type DataSaverMode,
} from '../../../../packages/contracts/account-settings';

export type PublicUser = {
  id: string;
  email: string;
  emailVerifiedAt: string | null;
  profile: {
    username: string;
    displayName: string;
    bio: string | null;
  };
};

export type AuthAction =
  | 'register'
  | 'login'
  | 'logout'
  | 'verify-email'
  | 'resend-verification'
  | 'request-password-reset'
  | 'reset-password'
  | 'profile'
  | 'settings'
  | 'sessions'
  | 'account'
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

export function readPublicUser(value: unknown): PublicUser | null {
  if (typeof value !== 'object' || value === null || !('user' in value)) return null;
  const user = value.user;
  if (typeof user !== 'object' || user === null) return null;
  if (!('id' in user) || !('email' in user) || !('emailVerifiedAt' in user) || !('profile' in user)) return null;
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

export { readAccountSettings };
export type { AccountSettings, DataSaverMode };

export function readVerificationUrl(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || !('verificationUrl' in value)) return null;
  return typeof value.verificationUrl === 'string' ? value.verificationUrl : null;
}
