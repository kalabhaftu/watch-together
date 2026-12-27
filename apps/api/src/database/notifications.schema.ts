import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './identity.schema.js';

export const notificationKindEnum = pgEnum('notification_kind', [
  'friend_request',
  'direct_message',
  'room_mention',
  'room_invitation',
  'screening_reminder',
  'missed_call',
  'media_processing_complete',
  'account_password_changed',
  'account_email_changed',
]);

export const userNotificationPreferences = pgTable(
  'user_notification_preferences',
  {
    userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
    friendRequestsEnabled: boolean('friend_requests_enabled').notNull().default(true),
    directMessagesEnabled: boolean('direct_messages_enabled').notNull().default(true),
    roomMentionsEnabled: boolean('room_mentions_enabled').notNull().default(true),
    roomInvitationsEnabled: boolean('room_invitations_enabled').notNull().default(true),
    mediaProcessingEnabled: boolean('media_processing_enabled').notNull().default(true),
    accountSecurityEnabled: boolean('account_security_enabled').notNull().default(true),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
);

export const userNotifications = pgTable(
  'user_notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    kind: notificationKindEnum('kind').notNull(),
    resourceId: uuid('resource_id').notNull(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    unreadCount: integer('unread_count').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    readAt: timestamp('read_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => ({
    userKindResourceUnique: uniqueIndex('user_notifications_group_unique').on(
      table.userId,
      table.kind,
      table.resourceId,
    ),
    userUpdated: index('user_notifications_user_updated_idx').on(table.userId, table.updatedAt),
    userUnread: index('user_notifications_user_unread_idx').on(table.userId, table.readAt, table.updatedAt),
    unreadCountRange: check('user_notifications_unread_count_range_check', sql`${table.unreadCount} >= 0`),
  }),
);
