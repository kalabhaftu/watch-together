import type { userNotifications } from '../database/schema.js';

export type NotificationKind = 'friend_request' | 'direct_message' | 'room_mention';

export type NotificationActor = { id: string; username: string; displayName: string } | null;

export type NotificationItem = {
  id: string;
  kind: NotificationKind;
  actor: NotificationActor;
  resourceId: string;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
  readAt: string | null;
};

export type NotificationPreferences = {
  friendRequests: boolean;
  directMessages: boolean;
  roomMentions: boolean;
};

export type NotificationRow = typeof userNotifications.$inferSelect;

export function serializeNotification(row: NotificationRow, actor: NotificationActor): NotificationItem {
  return {
    id: row.id,
    kind: row.kind,
    actor,
    resourceId: row.resourceId,
    unreadCount: row.unreadCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    readAt: row.readAt?.toISOString() ?? null,
  };
}
