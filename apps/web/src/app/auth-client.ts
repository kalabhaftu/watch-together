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
  method: 'GET' | 'POST' | 'PATCH',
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

export type DataSaverMode = 'auto' | 'high' | 'balanced' | 'data-saver' | 'extreme';

export type AccountSettings = {
  showPresenceToFriends: boolean;
  customStatus: string | null;
  dataSaverMode: DataSaverMode;
};

function validDataSaverMode(value: unknown): value is DataSaverMode {
  return value === 'auto' || value === 'high' || value === 'balanced' || value === 'data-saver' || value === 'extreme';
}

function validCustomStatus(value: unknown): value is string | null {
  return value === null || (
    typeof value === 'string' &&
    value.length > 0 &&
    value === value.trim() &&
    Array.from(value).length <= 80 &&
    !/[\u0000-\u001f\u007f]/u.test(value)
  );
}

export function readAccountSettings(value: unknown): AccountSettings | null {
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

export function readVerificationUrl(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || !('verificationUrl' in value)) return null;
  return typeof value.verificationUrl === 'string' ? value.verificationUrl : null;
}
