'use client';

import { isDirectCallId } from '../../../../../packages/contracts/direct-calls';
import { readNotificationsReadAllResponse } from '@/app/notifications/notifications-contract';
import { NotificationRequestError } from '@/app/notifications/notifications-client';
import { clearNotificationPageCache, loadConditionalNotificationPage } from '@/app/notifications/notification-page-cache';
import { readCallAwareNotificationPage, readCallAwareNotificationResponse } from './notification-contract';

async function request(path: string, method: 'GET' | 'POST') {
  let response: Response;
  try {
    response = await fetch(path, {
      method, credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new NotificationRequestError('The notifications service could not be reached.', 0);
  }
  let value: unknown;
  try { value = await response.json(); } catch {
    throw new NotificationRequestError('The notifications service returned an invalid response.', 502);
  }
  if (!response.ok) throw new NotificationRequestError('The notifications request could not be completed.', response.status);
  return value;
}

function invalidResponse(): never {
  throw new NotificationRequestError('The notifications service returned an invalid response.', 502);
}

/** Use this feed only when the interface can display missed calls. */
export async function loadCallAwareNotifications(page = 1) {
  if (!Number.isSafeInteger(page) || page < 1 || page > 100) {
    throw new NotificationRequestError('Invalid notification page.', 400);
  }
  return loadConditionalNotificationPage(
    '/api/notifications?page=' + page + '&includeScreenings=1&includeCalls=1&includeMedia=1&includeSecurity=1',
    readCallAwareNotificationPage,
  );
}

export async function markCallAwareNotificationRead(id: string) {
  if (!isDirectCallId(id)) throw new NotificationRequestError('Invalid notification identifier.', 400);
  const result = readCallAwareNotificationResponse(await request('/api/notifications/' + id.toLowerCase() + '/read', 'POST'));
  clearNotificationPageCache();
  return result?.notification ?? invalidResponse();
}

export async function markAllCallAwareNotificationsRead() {
  const result = readNotificationsReadAllResponse(await request(
    '/api/notifications/read-all?includeScreenings=1&includeCalls=1&includeMedia=1&includeSecurity=1', 'POST',
  ));
  clearNotificationPageCache();
  return result?.updatedCount ?? invalidResponse();
}
