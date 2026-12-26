export type NotificationKind = 'friend_request' | 'direct_message' | 'room_mention' | 'room_invitation' | 'screening_reminder';

export type NotificationActor = {
  id: string;
  username: string;
  displayName: string;
};

export type NotificationItem = {
  id: string;
  kind: NotificationKind;
  actor: NotificationActor | null;
  resourceId: string;
  resourceName: string | null;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
  readAt: string | null;
};

export type NotificationPage = {
  page: number;
  totalPages: number;
  unreadCount: number;
  items: NotificationItem[];
};

export type NotificationPreferences = {
  friendRequests: boolean;
  directMessages: boolean;
  roomMentions: boolean;
  roomInvitations: boolean;
};

export type NotificationPreferencesPatch = Partial<NotificationPreferences>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL_PATTERN = /[\u0000-\u001f\u007f-\u009f]/u;
const MAX_COUNT = Number.MAX_SAFE_INTEGER;
const MAX_ITEM_UNREAD_COUNT = 2_147_483_647;
const MAX_PAGE = 100;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= MAX_COUNT;
}

function isItemUnreadCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= MAX_ITEM_UNREAD_COUNT;
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));
}

function isResourceId(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

function readActor(value: unknown): NotificationActor | null | undefined {
  if (value === null) return null;
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'username', 'displayName'])) return undefined;
  return typeof value.id === 'string' && UUID_PATTERN.test(value.id) &&
    typeof value.username === 'string' && /^[a-z0-9_]{3,24}$/.test(value.username) &&
    typeof value.displayName === 'string' && value.displayName.trim() === value.displayName &&
    value.displayName.length > 0 && Array.from(value.displayName).length <= 50 && !CONTROL_PATTERN.test(value.displayName)
    ? { id: value.id, username: value.username, displayName: value.displayName }
    : undefined;
}

export function readNotificationItem(value: unknown): NotificationItem | null {
  if (!isRecord(value) || !hasExactKeys(value, [
    'id', 'kind', 'actor', 'resourceId', 'resourceName', 'unreadCount', 'createdAt', 'updatedAt', 'readAt',
  ])) return null;
  const actor = readActor(value.actor);
  const resourceName = value.resourceName;
  if (
    typeof value.id !== 'string' || !UUID_PATTERN.test(value.id) ||
    (value.kind !== 'friend_request' && value.kind !== 'direct_message' && value.kind !== 'room_mention' &&
      value.kind !== 'room_invitation' && value.kind !== 'screening_reminder') || actor === undefined ||
    !isResourceId(value.resourceId) || !isItemUnreadCount(value.unreadCount) ||
    (resourceName !== null && (typeof resourceName !== 'string' || resourceName.trim() !== resourceName ||
      !resourceName || Array.from(resourceName).length > 80 || CONTROL_PATTERN.test(resourceName))) ||
    !isTimestamp(value.createdAt) || !isTimestamp(value.updatedAt) ||
    (value.readAt !== null && !isTimestamp(value.readAt))
  ) return null;
  return {
    id: value.id,
    kind: value.kind,
    actor,
    resourceId: value.resourceId,
    resourceName,
    unreadCount: value.unreadCount,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    readAt: value.readAt,
  };
}

export function readNotificationPage(value: unknown): NotificationPage | null {
  if (!isRecord(value) || !hasExactKeys(value, ['page', 'totalPages', 'unreadCount', 'items'])) return null;
  if (
    typeof value.page !== 'number' || !Number.isSafeInteger(value.page) || value.page < 1 || value.page > MAX_PAGE ||
    !isCount(value.totalPages) || value.totalPages > MAX_PAGE || !isCount(value.unreadCount) ||
    !Array.isArray(value.items) || value.items.length > 20
  ) return null;
  const items = value.items.map(readNotificationItem);
  if (!items.every((item): item is NotificationItem => item !== null)) return null;
  if (new Set(items.map((item) => item.id)).size !== items.length) return null;
  return { page: value.page, totalPages: value.totalPages, unreadCount: value.unreadCount, items };
}

export function readNotificationResponse(value: unknown): { notification: NotificationItem } | null {
  if (!isRecord(value) || !hasExactKeys(value, ['notification'])) return null;
  const notification = readNotificationItem(value.notification);
  return notification ? { notification } : null;
}

export function readNotificationsReadAllResponse(value: unknown): { updatedCount: number } | null {
  return isRecord(value) && hasExactKeys(value, ['updatedCount']) && isCount(value.updatedCount)
    ? { updatedCount: value.updatedCount }
    : null;
}

export function readNotificationPreferences(value: unknown): NotificationPreferences | null {
  if (!isRecord(value) || !hasExactKeys(value, ['preferences']) || !isRecord(value.preferences) ||
    !hasExactKeys(value.preferences, ['friendRequests', 'directMessages', 'roomMentions', 'roomInvitations'])) return null;
  return typeof value.preferences.friendRequests === 'boolean' && typeof value.preferences.directMessages === 'boolean' &&
    typeof value.preferences.roomMentions === 'boolean' && typeof value.preferences.roomInvitations === 'boolean'
    ? {
        friendRequests: value.preferences.friendRequests,
        directMessages: value.preferences.directMessages,
        roomMentions: value.preferences.roomMentions,
        roomInvitations: value.preferences.roomInvitations,
      }
    : null;
}

export function readNotificationPreferencesPatch(value: unknown): NotificationPreferencesPatch | null {
  if (!isRecord(value)) return null;
  const keys = Object.keys(value);
  if (keys.length === 0 || keys.some((key) =>
    key !== 'friendRequests' && key !== 'directMessages' && key !== 'roomMentions' && key !== 'roomInvitations')) return null;
  const patch: NotificationPreferencesPatch = {};
  if (Object.hasOwn(value, 'friendRequests')) {
    if (typeof value.friendRequests !== 'boolean') return null;
    patch.friendRequests = value.friendRequests;
  }
  if (Object.hasOwn(value, 'directMessages')) {
    if (typeof value.directMessages !== 'boolean') return null;
    patch.directMessages = value.directMessages;
  }
  if (Object.hasOwn(value, 'roomMentions')) {
    if (typeof value.roomMentions !== 'boolean') return null;
    patch.roomMentions = value.roomMentions;
  }
  if (Object.hasOwn(value, 'roomInvitations')) {
    if (typeof value.roomInvitations !== 'boolean') return null;
    patch.roomInvitations = value.roomInvitations;
  }
  return patch;
}
