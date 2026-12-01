import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import {
  directConversations,
  userNotificationPreferences,
  userNotifications,
} from '../database/schema.js';

type NotificationTransaction = Pick<ApplicationDatabase, 'select' | 'insert' | 'update' | 'delete'>;

export async function createFriendRequestNotification(
  tx: NotificationTransaction,
  recipientId: string,
  requestId: string,
  requesterId: string,
): Promise<void> {
  await tx
    .insert(userNotificationPreferences)
    .values({ userId: recipientId })
    .onConflictDoNothing({ target: userNotificationPreferences.userId });
  const [preferences] = await tx
    .select({ enabled: userNotificationPreferences.friendRequestsEnabled })
    .from(userNotificationPreferences)
    .where(eq(userNotificationPreferences.userId, recipientId))
    .for('share')
    .limit(1);
  if (!(preferences?.enabled ?? true)) return;

  const now = new Date();
  await tx
    .insert(userNotifications)
    .values({
      userId: recipientId,
      kind: 'friend_request',
      resourceId: requestId,
      actorId: requesterId,
      unreadCount: 1,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [userNotifications.userId, userNotifications.kind, userNotifications.resourceId],
      set: { actorId: requesterId, unreadCount: 1, updatedAt: now, readAt: null },
    });
}

export async function createDirectMessageNotification(
  tx: NotificationTransaction,
  recipientId: string,
  conversationId: string,
  senderId: string,
): Promise<void> {
  await tx
    .insert(userNotificationPreferences)
    .values({ userId: recipientId })
    .onConflictDoNothing({ target: userNotificationPreferences.userId });
  const [preferences] = await tx
    .select({ enabled: userNotificationPreferences.directMessagesEnabled })
    .from(userNotificationPreferences)
    .where(eq(userNotificationPreferences.userId, recipientId))
    .for('share')
    .limit(1);
  if (!(preferences?.enabled ?? true)) return;

  const now = new Date();
  await tx
    .insert(userNotifications)
    .values({
      userId: recipientId,
      kind: 'direct_message',
      resourceId: conversationId,
      actorId: senderId,
      unreadCount: 1,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [userNotifications.userId, userNotifications.kind, userNotifications.resourceId],
      set: {
        actorId: senderId,
        unreadCount: sql`LEAST(${userNotifications.unreadCount}::bigint + 1, 2147483647)::int`,
        updatedAt: now,
        readAt: null,
      },
    });
}

export async function markFriendRequestNotificationRead(
  tx: NotificationTransaction,
  userId: string,
  requestId: string,
): Promise<void> {
  await tx
    .update(userNotifications)
    .set({ readAt: new Date(), unreadCount: 0 })
    .where(and(
      eq(userNotifications.userId, userId),
      eq(userNotifications.kind, 'friend_request'),
      eq(userNotifications.resourceId, requestId),
      isNull(userNotifications.readAt),
    ));
}

export async function markDirectMessageNotificationRead(
  tx: NotificationTransaction,
  userId: string,
  conversationId: string,
): Promise<void> {
  await tx
    .update(userNotifications)
    .set({ readAt: new Date(), unreadCount: 0 })
    .where(and(
      eq(userNotifications.userId, userId),
      eq(userNotifications.kind, 'direct_message'),
      eq(userNotifications.resourceId, conversationId),
      isNull(userNotifications.readAt),
    ));
}

export async function deletePairDirectMessageNotifications(
  tx: NotificationTransaction,
  userOneId: string,
  userTwoId: string,
): Promise<void> {
  const [conversation] = await tx
    .select({ id: directConversations.id })
    .from(directConversations)
    .where(and(
      eq(directConversations.userOneId, userOneId),
      eq(directConversations.userTwoId, userTwoId),
    ))
    .limit(1);
  if (!conversation) return;

  await tx
    .delete(userNotifications)
    .where(and(
      eq(userNotifications.kind, 'direct_message'),
      eq(userNotifications.resourceId, conversation.id),
      inArray(userNotifications.userId, [userOneId, userTwoId]),
    ));
}
