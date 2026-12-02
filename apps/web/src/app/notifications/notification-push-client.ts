import {
  readNotificationPushConfiguration,
  readNotificationPushMutationResult,
  readNotificationPushRegistrationStatus,
  readNotificationPushSubscription,
  type NotificationPushConfiguration,
  type NotificationPushSubscription,
} from '../../../../../packages/contracts/notification-push';

export class NotificationPushRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'NotificationPushRequestError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function responseMessage(value: unknown): string | null {
  return isRecord(value) && typeof value.message === 'string' && value.message.length > 0 && value.message.length <= 240
    ? value.message
    : null;
}

async function request(path: string, method: 'GET' | 'POST' | 'DELETE', body?: unknown): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body === undefined
        ? { accept: 'application/json' }
        : { accept: 'application/json', 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new NotificationPushRequestError('The browser notification service could not be reached. Try again shortly.', 0);
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    if (response.ok) {
      throw new NotificationPushRequestError('The browser notification service returned an unexpected response.', 502);
    }
  }
  if (!response.ok) {
    const fallback = response.status === 401
      ? 'Sign in to manage browser notifications.'
      : response.status === 429
        ? 'Too many browser notification changes. Try again shortly.'
        : 'The browser notification service is temporarily unavailable.';
    throw new NotificationPushRequestError(responseMessage(payload) ?? fallback, response.status);
  }
  return payload;
}

export async function loadNotificationPushConfiguration(): Promise<NotificationPushConfiguration> {
  const value = await request('/api/notifications/push/config', 'GET');
  const configuration = readNotificationPushConfiguration(value);
  if (!configuration) {
    throw new NotificationPushRequestError('The browser notification service returned an unexpected configuration.', 502);
  }
  return configuration;
}

export async function saveNotificationPushSubscription(value: unknown): Promise<void> {
  const subscription = readNotificationPushSubscription(value);
  if (!subscription) throw new NotificationPushRequestError('This browser subscription is invalid.', 400);
  const result = await request('/api/notifications/push/subscriptions', 'POST', subscription);
  if (!readNotificationPushMutationResult(result, 'saved')) {
    throw new NotificationPushRequestError('The browser notification service returned an unexpected response.', 502);
  }
}

export async function isNotificationPushSubscriptionRegistered(endpoint: string): Promise<boolean> {
  const result = await request('/api/notifications/push/subscriptions/status', 'POST', { endpoint });
  const status = readNotificationPushRegistrationStatus(result);
  if (!status) throw new NotificationPushRequestError('The browser notification service returned an unexpected response.', 502);
  return status.registered;
}

export async function removeNotificationPushSubscription(endpoint: string): Promise<void> {
  const result = await request('/api/notifications/push/subscriptions', 'DELETE', { endpoint });
  if (!readNotificationPushMutationResult(result, 'removed')) {
    throw new NotificationPushRequestError('The browser notification service returned an unexpected response.', 502);
  }
}

export function notificationPushSubscriptionPayload(subscription: PushSubscription): NotificationPushSubscription {
  const value = readNotificationPushSubscription(subscription.toJSON());
  if (!value) throw new NotificationPushRequestError('This browser subscription is incomplete.', 400);
  return value;
}
