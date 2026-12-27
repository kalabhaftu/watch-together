import {
  readNotificationItem,
  readNotificationPage,
  type NotificationItem,
  type NotificationPage,
} from '@/app/notifications/notifications-contract';

export type CallAwareNotificationItem = NotificationItem | (Omit<NotificationItem, 'kind'> & { kind: 'missed_call' | 'media_processing_complete' | 'account_password_changed' | 'account_email_changed' });
export type CallAwareNotificationPage = Omit<NotificationPage, 'items'> & { items: CallAwareNotificationItem[] };

function extendedKind(value: unknown): 'missed_call' | 'media_processing_complete' | 'account_password_changed' | 'account_email_changed' | null {
  if (typeof value !== 'object' || value === null || !('kind' in value)) return null;
  return value.kind === 'missed_call' || value.kind === 'media_processing_complete' ||
    value.kind === 'account_password_changed' || value.kind === 'account_email_changed' ? value.kind : null;
}

function asLegacyKind(value: unknown): unknown {
  return extendedKind(value) ? { ...(value as Record<string, unknown>), kind: 'direct_message' } : value;
}

export function readCallAwareNotificationPage(value: unknown): CallAwareNotificationPage | null {
  if (typeof value !== 'object' || value === null || !('items' in value) || !Array.isArray(value.items)) return null;
  const original = value.items;
  const page = readNotificationPage({ ...value, items: original.map(asLegacyKind) });
  if (!page) return null;
  return {
    ...page,
    items: page.items.map((item, index) => extendedKind(original[index]) ? { ...item, kind: extendedKind(original[index])! } : item),
  };
}

export function readCallAwareNotificationResponse(value: unknown): { notification: CallAwareNotificationItem } | null {
  if (typeof value !== 'object' || value === null || !('notification' in value) || Object.keys(value).length !== 1) return null;
  const item = readNotificationItem(asLegacyKind(value.notification));
  return item ? { notification: extendedKind(value.notification) ? { ...item, kind: extendedKind(value.notification)! } : item } : null;
}
