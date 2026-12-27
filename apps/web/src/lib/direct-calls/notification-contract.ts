import {
  readNotificationItem,
  readNotificationPage,
  type NotificationItem,
  type NotificationPage,
} from '@/app/notifications/notifications-contract';

export type CallAwareNotificationItem = NotificationItem | (Omit<NotificationItem, 'kind'> & { kind: 'missed_call' });
export type CallAwareNotificationPage = Omit<NotificationPage, 'items'> & { items: CallAwareNotificationItem[] };

function isMissedCall(value: unknown): boolean {
  return typeof value === 'object' && value !== null && 'kind' in value && value.kind === 'missed_call';
}

function asLegacyKind(value: unknown): unknown {
  return isMissedCall(value) ? { ...(value as Record<string, unknown>), kind: 'direct_message' } : value;
}

export function readCallAwareNotificationPage(value: unknown): CallAwareNotificationPage | null {
  if (typeof value !== 'object' || value === null || !('items' in value) || !Array.isArray(value.items)) return null;
  const original = value.items;
  const page = readNotificationPage({ ...value, items: original.map(asLegacyKind) });
  if (!page) return null;
  return {
    ...page,
    items: page.items.map((item, index) => isMissedCall(original[index]) ? { ...item, kind: 'missed_call' } : item),
  };
}

export function readCallAwareNotificationResponse(value: unknown): { notification: CallAwareNotificationItem } | null {
  if (typeof value !== 'object' || value === null || !('notification' in value) || Object.keys(value).length !== 1) return null;
  const item = readNotificationItem(asLegacyKind(value.notification));
  return item ? { notification: isMissedCall(value.notification) ? { ...item, kind: 'missed_call' } : item } : null;
}
