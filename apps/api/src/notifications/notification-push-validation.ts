import { BadRequestException } from '@nestjs/common';
import {
  readNotificationPushSubscription,
  type NotificationPushSubscription,
} from '../../../../packages/contracts/notification-push.js';

const PUSH_SERVICE_HOSTS = [
  'fcm.googleapis.com',
  'android.googleapis.com',
  'push.services.mozilla.com',
  'push.apple.com',
  'notify.windows.com',
  'push.samsung.com',
  'push.services.opera.com',
] as const;

export function notificationPushSubscription(value: unknown): NotificationPushSubscription {
  const subscription = readNotificationPushSubscription(value);
  if (!subscription || !isAllowedNotificationPushEndpoint(subscription.endpoint)) {
    throw new BadRequestException('The push subscription is invalid.');
  }
  if (subscription.expirationTime !== null && subscription.expirationTime <= Date.now()) {
    throw new BadRequestException('The push subscription has expired.');
  }
  return subscription;
}

export function notificationPushEndpoint(value: unknown): string {
  if (!isRecord(value) || Object.keys(value).length !== 1 || typeof value.endpoint !== 'string') {
    throw new BadRequestException('A push subscription endpoint is required.');
  }
  if (!isAllowedNotificationPushEndpoint(value.endpoint)) throw new BadRequestException('The push subscription endpoint is invalid.');
  return new URL(value.endpoint).toString();
}

export function rejectEmptyPushQuery(value: unknown): void {
  if (!isRecord(value) || Object.keys(value).length > 0) {
    throw new BadRequestException('This push notification route does not accept query parameters.');
  }
}

export function isAllowedNotificationPushEndpoint(value: string): boolean {
  if (value.length > 2_048) return false;
  try {
    const endpoint = new URL(value);
    if (
      endpoint.protocol !== 'https:' ||
      endpoint.username !== '' ||
      endpoint.password !== '' ||
      (endpoint.port !== '' && endpoint.port !== '443')
    ) return false;
    if (endpoint.toString().length > 2_048) return false;
    const hostname = endpoint.hostname.toLowerCase();
    return PUSH_SERVICE_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`));
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
