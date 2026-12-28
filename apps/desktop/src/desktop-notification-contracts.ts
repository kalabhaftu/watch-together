export type DesktopNotificationKind = 'friend_request' | 'direct_message' | 'room_mention' | 'room_invitation' | 'missed_call' | 'media_processing_complete' | 'account_password_changed' | 'account_email_changed';

export type DesktopNotificationActor = {
  id: string;
  username: string;
  displayName: string;
};

export type DesktopNotificationItem = {
  id: string;
  kind: DesktopNotificationKind;
  actor: DesktopNotificationActor | null;
  resourceId: string;
  resourceName: string | null;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
  readAt: string | null;
};

export type DesktopNotificationPage = {
  page: number;
  totalPages: number;
  unreadCount: number;
  items: DesktopNotificationItem[];
};

export type DesktopNotificationPreferences = {
  friendRequests: boolean;
  directMessages: boolean;
  roomMentions: boolean;
  roomInvitations: boolean;
};

export type DesktopNotificationPreferencesPatch = Partial<DesktopNotificationPreferences>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL_PATTERN = /[\u0000-\u001f\u007f-\u009f]/u;
const MAX_PAGE = 100;
const MAX_PAGE_COUNT = 20;
const MAX_SAFE_COUNT = Number.MAX_SAFE_INTEGER;
const MAX_ITEM_UNREAD_COUNT = 2_147_483_647;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));
}

function isResourceId(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

function isResourceName(value: unknown): value is string | null {
  return value === null || (
    typeof value === 'string' && value.trim() === value && value.length > 0 &&
    Array.from(value).length <= 80 && !CONTROL_PATTERN.test(value)
  );
}

function isActor(value: unknown): value is DesktopNotificationActor | null {
  if (value === null) return true;
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'username', 'displayName'])) return false;
  return typeof value.id === 'string' && UUID_PATTERN.test(value.id) &&
    typeof value.username === 'string' && /^[a-z0-9_]{3,24}$/.test(value.username) &&
    typeof value.displayName === 'string' && value.displayName.trim() === value.displayName &&
    value.displayName.length > 0 && Array.from(value.displayName).length <= 50 && !CONTROL_PATTERN.test(value.displayName);
}

export function readDesktopNotificationItem(value: unknown): DesktopNotificationItem | null {
  if (!isRecord(value) || !hasExactKeys(value, [
    'id', 'kind', 'actor', 'resourceId', 'resourceName', 'unreadCount', 'createdAt', 'updatedAt', 'readAt',
  ])) return null;
  if (
    typeof value.id !== 'string' || !UUID_PATTERN.test(value.id) ||
    (value.kind !== 'friend_request' && value.kind !== 'direct_message' && value.kind !== 'room_mention' && value.kind !== 'room_invitation' && value.kind !== 'missed_call' && value.kind !== 'media_processing_complete' && value.kind !== 'account_password_changed' && value.kind !== 'account_email_changed') || !isActor(value.actor) ||
    !isResourceId(value.resourceId) || typeof value.unreadCount !== 'number' ||
    !isResourceName(value.resourceName) ||
    !Number.isSafeInteger(value.unreadCount) || value.unreadCount < 0 || value.unreadCount > MAX_ITEM_UNREAD_COUNT ||
    !isTimestamp(value.createdAt) || !isTimestamp(value.updatedAt) ||
    (value.readAt !== null && !isTimestamp(value.readAt))
  ) return null;
  return {
    id: value.id,
    kind: value.kind,
    actor: value.actor,
    resourceId: value.resourceId,
    resourceName: value.resourceName,
    unreadCount: value.unreadCount,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    readAt: value.readAt,
  };
}

export function readDesktopNotificationPage(value: unknown): DesktopNotificationPage | null {
  if (!isRecord(value) || !hasExactKeys(value, ['page', 'totalPages', 'unreadCount', 'items'])) return null;
  if (
    typeof value.page !== 'number' || !Number.isSafeInteger(value.page) || value.page < 1 || value.page > MAX_PAGE ||
    typeof value.totalPages !== 'number' || !Number.isSafeInteger(value.totalPages) || value.totalPages < 0 || value.totalPages > MAX_PAGE ||
    typeof value.unreadCount !== 'number' || !Number.isSafeInteger(value.unreadCount) || value.unreadCount < 0 || value.unreadCount > MAX_SAFE_COUNT ||
    !Array.isArray(value.items) || value.items.length > MAX_PAGE_COUNT
  ) return null;
  const items = value.items.map(readDesktopNotificationItem);
  if (!items.every((item): item is DesktopNotificationItem => item !== null)) return null;
  if (new Set(items.map((item) => item.id)).size !== items.length) return null;
  return { page: value.page, totalPages: value.totalPages, unreadCount: value.unreadCount, items };
}

export function readDesktopNotificationResponse(value: unknown): { notification: DesktopNotificationItem } | null {
  if (!isRecord(value) || !hasExactKeys(value, ['notification'])) return null;
  const notification = readDesktopNotificationItem(value.notification);
  return notification ? { notification } : null;
}

export function readDesktopNotificationReadAllResponse(value: unknown): { updatedCount: number } | null {
  return isRecord(value) && hasExactKeys(value, ['updatedCount']) &&
    typeof value.updatedCount === 'number' && Number.isSafeInteger(value.updatedCount) && value.updatedCount >= 0 && value.updatedCount <= MAX_SAFE_COUNT
    ? { updatedCount: value.updatedCount }
    : null;
}

export function readDesktopNotificationPreferences(value: unknown): DesktopNotificationPreferences | null {
  if (!isRecord(value) || !hasExactKeys(value, ['preferences']) || !isRecord(value.preferences) ||
    !hasExactKeys(value.preferences, ['friendRequests', 'directMessages', 'roomMentions', 'roomInvitations'])) return null;
  return typeof value.preferences.friendRequests === 'boolean' && typeof value.preferences.directMessages === 'boolean' &&
    typeof value.preferences.roomMentions === 'boolean' && typeof value.preferences.roomInvitations === 'boolean'
    ? { friendRequests: value.preferences.friendRequests, directMessages: value.preferences.directMessages, roomMentions: value.preferences.roomMentions, roomInvitations: value.preferences.roomInvitations }
    : null;
}
