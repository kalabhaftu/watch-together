import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import {
  directConversations,
  notificationPushOutbox,
  notificationPushSubscriptions,
  userNotificationPreferences,
  userNotifications,
} from '../database/schema.js';
import type { NotificationKind } from './notification.contracts.js';

export type NotificationTransaction = Pick<ApplicationDatabase, 'select' | 'insert' | 'update' | 'delete'>;

type NotificationPreferenceColumn =
  | 'friendRequestsEnabled'
  | 'directMessagesEnabled'
  | 'roomMentionsEnabled'
  | 'roomInvitationsEnabled'
  | 'accountSecurityEnabled';

async function preferenceEnabled(
  tx: NotificationTransaction,
  userId: string,
  column: NotificationPreferenceColumn,
): Promise<boolean> {
  await tx
    .insert(userNotificationPreferences)
    .values({ userId })
    .onConflictDoNothing({ target: userNotificationPreferences.userId });
  const [preferences] = await tx
    .select({ enabled: userNotificationPreferences[column] })
    .from(userNotificationPreferences)
    .where(eq(userNotificationPreferences.userId, userId))
    .for('share')
    .limit(1);
  return preferences?.enabled ?? true;
}

export async function createFriendRequestNotification(
  tx: NotificationTransaction,
  recipientId: string,
  requestId: string,
  requesterId: string,
): Promise<void> {
  if (!(await preferenceEnabled(tx, recipientId, 'friendRequestsEnabled'))) return;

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
  await queueGenericPushNotification(tx, recipientId, 'friend_request', now);
}

export async function createDirectMessageNotification(
  tx: NotificationTransaction,
  recipientId: string,
  conversationId: string,
  senderId: string,
): Promise<void> {
  if (!(await preferenceEnabled(tx, recipientId, 'directMessagesEnabled'))) return;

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
  await queueGenericPushNotification(tx, recipientId, 'direct_message', now);
}

export async function createAccountSecurityNotification(
  tx: NotificationTransaction,
  userId: string,
  kind: 'account_password_changed' | 'account_email_changed',
  now: Date,
): Promise<void> {
  if (!(await preferenceEnabled(tx, userId, 'accountSecurityEnabled'))) return;
  await tx.insert(userNotifications).values({
    userId, kind, resourceId: userId, unreadCount: 1, createdAt: now, updatedAt: now,
  }).onConflictDoUpdate({
    target: [userNotifications.userId, userNotifications.kind, userNotifications.resourceId],
    set: {
      unreadCount: sql`LEAST(${userNotifications.unreadCount}::bigint + 1, 2147483647)::int`,
      updatedAt: now, readAt: null,
    },
  });
  await queueGenericPushNotification(tx, userId, kind, now);
}

/** Called once while transitioning an authorized ringing call to missed. */
export async function createMissedCallNotification(
  tx: NotificationTransaction, recipientId: string, callId: string, callerId: string, now: Date,
): Promise<void> {
  if (!(await preferenceEnabled(tx, recipientId, 'directMessagesEnabled'))) return;
  await tx.insert(userNotifications).values({
    userId: recipientId, kind: 'missed_call', resourceId: callId, actorId: callerId,
    unreadCount: 1, createdAt: now, updatedAt: now,
  }).onConflictDoNothing({
    target: [userNotifications.userId, userNotifications.kind, userNotifications.resourceId],
  });
  await queueGenericPushNotification(tx, recipientId, 'missed_call', now);
}

export async function createRoomMentionNotification(
  tx: NotificationTransaction,
  recipientId: string,
  roomId: string,
  senderId: string,
): Promise<void> {
  if (!(await preferenceEnabled(tx, recipientId, 'roomMentionsEnabled'))) return;

  const now = new Date();
  await tx
    .insert(userNotifications)
    .values({
      userId: recipientId,
      kind: 'room_mention',
      resourceId: roomId,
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
  await queueGenericPushNotification(tx, recipientId, 'room_mention', now);
}

export async function createRoomInvitationNotification(
  tx: NotificationTransaction,
  recipientId: string,
  invitationId: string,
  inviterId: string,
): Promise<void> {
  if (!(await preferenceEnabled(tx, recipientId, 'roomInvitationsEnabled'))) return;

  const now = new Date();
  await tx
    .insert(userNotifications)
    .values({
      userId: recipientId,
      kind: 'room_invitation',
      resourceId: invitationId,
      actorId: inviterId,
      unreadCount: 1,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [userNotifications.userId, userNotifications.kind, userNotifications.resourceId],
      set: { actorId: inviterId, unreadCount: 1, updatedAt: now, readAt: null },
    });
  await queueGenericPushNotification(tx, recipientId, 'room_invitation', now);
}

/** Called under the room lock after checking the recipient's current membership and RSVP. */
export async function createScreeningReminderNotification(
  tx: NotificationTransaction, recipientId: string, roomId: string, now: Date,
): Promise<void> {
  await tx.insert(userNotifications).values({
    userId: recipientId, kind: 'screening_reminder', resourceId: roomId,
    actorId: null, unreadCount: 1, createdAt: now, updatedAt: now,
  }).onConflictDoUpdate({
    target: [userNotifications.userId, userNotifications.kind, userNotifications.resourceId],
    set: {
      unreadCount: sql`case when ${userNotifications.readAt} is not null then 1
        else least(${userNotifications.unreadCount}::bigint + 1, 2147483647)::int end`,
      updatedAt: now, readAt: null,
    },
  });
  await queueGenericPushNotification(tx, recipientId, 'screening_reminder', now);
}

export async function deleteScreeningReminderNotifications(
  tx: NotificationTransaction, roomId: string, userId?: string,
): Promise<void> {
  await tx.delete(userNotifications).where(and(
    eq(userNotifications.kind, 'screening_reminder'),
    eq(userNotifications.resourceId, roomId),
    userId ? eq(userNotifications.userId, userId) : undefined,
  ));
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

export async function markRoomMentionNotificationRead(
  tx: NotificationTransaction,
  userId: string,
  roomId: string,
): Promise<void> {
  await tx
    .update(userNotifications)
    .set({ readAt: sql<Date>`coalesce(${userNotifications.readAt}, now())`, unreadCount: 0 })
    .where(and(
      eq(userNotifications.userId, userId),
      eq(userNotifications.kind, 'room_mention'),
      eq(userNotifications.resourceId, roomId),
      isNull(userNotifications.readAt),
    ));
}

export async function deleteRoomMentionNotification(
  tx: NotificationTransaction,
  userId: string,
  roomId: string,
): Promise<void> {
  await tx
    .delete(userNotifications)
    .where(and(
      eq(userNotifications.userId, userId),
      eq(userNotifications.kind, 'room_mention'),
      eq(userNotifications.resourceId, roomId),
    ));
}

export async function deleteRoomInvitationNotification(
  tx: NotificationTransaction,
  userId: string,
  invitationId: string,
): Promise<void> {
  await tx
    .delete(userNotifications)
    .where(and(
      eq(userNotifications.userId, userId),
      eq(userNotifications.kind, 'room_invitation'),
      eq(userNotifications.resourceId, invitationId),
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

async function queueGenericPushNotification(
  tx: NotificationTransaction,
  userId: string,
  kind: NotificationKind,
  now: Date,
): Promise<void> {
  const [subscription] = await tx
    .select({ id: notificationPushSubscriptions.id })
    .from(notificationPushSubscriptions)
    .where(eq(notificationPushSubscriptions.userId, userId))
    .limit(1);
  if (!subscription) return;

  const dedupeBucket = new Date(Math.floor(now.getTime() / 60_000) * 60_000);
  await tx
    .insert(notificationPushOutbox)
    .values({ userId, kind, dedupeBucket, createdAt: now, availableAt: now })
    .onConflictDoNothing({
      target: [notificationPushOutbox.userId, notificationPushOutbox.kind, notificationPushOutbox.dedupeBucket],
    });
}
