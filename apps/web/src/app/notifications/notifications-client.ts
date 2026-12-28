import {
  readNotificationPage,
  readNotificationResponse,
  readNotificationsReadAllResponse,
  type NotificationPage,
  type NotificationItem,
} from './notifications-contract';
import {
  readUnifiedNotificationPreferences, readUnifiedNotificationPreferencesPatch, type UnifiedNotificationPreferences,
} from '../../../../../packages/contracts/notification-unified-preferences';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class NotificationRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'NotificationRequestError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorMessage(value: unknown): string | null {
  return isRecord(value) && typeof value.message === 'string' && value.message.length > 0 && value.message.length <= 240
    ? value.message
    : null;
}

async function request(path: string, method: 'GET' | 'POST' | 'PATCH', body?: unknown): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body === undefined ? { accept: 'application/json' } : { accept: 'application/json', 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new NotificationRequestError('The notifications service could not be reached. Try again shortly.', 0);
  }
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    if (response.ok) throw new NotificationRequestError('The notifications service returned an unexpected response.', 502);
  }
  if (!response.ok) {
    const fallback = response.status === 401
      ? 'Sign in to view notifications.'
      : response.status === 429
        ? 'Too many notification changes. Try again shortly.'
        : 'The notifications service is temporarily unavailable.';
    throw new NotificationRequestError(errorMessage(payload) ?? fallback, response.status);
  }
  return payload;
}

export async function loadNotifications(page = 1): Promise<NotificationPage> {
  if (!Number.isSafeInteger(page) || page < 1 || page > 100) {
    throw new NotificationRequestError('This notifications page is invalid.', 400);
  }
  const value = await request(`/api/notifications?page=${page}&includeScreenings=1`, 'GET');
  const result = readNotificationPage(value);
  if (!result) throw new NotificationRequestError('The notifications service returned an unexpected response.', 502);
  return result;
}

export async function markNotificationRead(id: string): Promise<NotificationItem> {
  if (!UUID_PATTERN.test(id)) throw new NotificationRequestError('This notification is invalid.', 400);
  const value = await request(`/api/notifications/${encodeURIComponent(id)}/read`, 'POST');
  const result = readNotificationResponse(value);
  if (!result) throw new NotificationRequestError('The notifications service returned an unexpected response.', 502);
  return result.notification;
}

export async function markAllNotificationsRead(): Promise<number> {
  const value = await request('/api/notifications/read-all?includeScreenings=1', 'POST');
  const result = readNotificationsReadAllResponse(value);
  if (!result) throw new NotificationRequestError('The notifications service returned an unexpected response.', 502);
  return result.updatedCount;
}

export async function loadNotificationPreferences(): Promise<UnifiedNotificationPreferences> {
  const value = await request('/api/notifications/unified-preferences', 'GET');
  const result = readUnifiedNotificationPreferences(value);
  if (!result) throw new NotificationRequestError('The notification preferences service returned an unexpected response.', 502);
  return result;
}

export async function updateNotificationPreferences(patch: Partial<UnifiedNotificationPreferences>): Promise<UnifiedNotificationPreferences> {
  const validatedPatch = readUnifiedNotificationPreferencesPatch(patch);
  if (!validatedPatch) throw new NotificationRequestError('Choose at least one notification preference to update.', 400);
  const value = await request('/api/notifications/unified-preferences', 'PATCH', validatedPatch);
  const result = readUnifiedNotificationPreferences(value);
  if (!result) throw new NotificationRequestError('The notification preferences service returned an unexpected response.', 502);
  return result;
}
