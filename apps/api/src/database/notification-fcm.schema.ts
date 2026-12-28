import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import { users } from './identity.schema.js';
import { userNotifications } from './notifications.schema.js';

export const notificationFcmDevices = pgTable('notification_fcm_devices', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: varchar('token_hash', { length: 64 }).notNull(),
  encryptedToken: text('encrypted_token').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
}, (table) => ({
  tokenUnique: uniqueIndex('notification_fcm_devices_token_hash_unique').on(table.tokenHash),
  userUpdated: index('notification_fcm_devices_user_updated_idx').on(table.userId, table.updatedAt),
  hashLength: check('notification_fcm_devices_hash_length_check', sql`char_length(${table.tokenHash}) = 64`),
}));

export const notificationFcmOutbox = pgTable('notification_fcm_outbox', {
  id: uuid('id').defaultRandom().primaryKey(),
  notificationId: uuid('notification_id').notNull().references(() => userNotifications.id, { onDelete: 'cascade' }),
  deviceId: uuid('device_id').notNull().references(() => notificationFcmDevices.id, { onDelete: 'cascade' }),
  dedupeBucket: timestamp('dedupe_bucket', { withTimezone: true, mode: 'date' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  availableAt: timestamp('available_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  claimedAt: timestamp('claimed_at', { withTimezone: true, mode: 'date' }),
  attempts: integer('attempts').default(0).notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true, mode: 'date' }),
  failedAt: timestamp('failed_at', { withTimezone: true, mode: 'date' }),
}, (table) => ({
  dedupe: uniqueIndex('notification_fcm_outbox_device_notification_bucket_unique')
    .on(table.deviceId, table.notificationId, table.dedupeBucket),
  available: index('notification_fcm_outbox_available_idx').on(table.availableAt, table.createdAt, table.claimedAt),
  attemptsRange: check('notification_fcm_outbox_attempts_range_check', sql`${table.attempts} >= 0 AND ${table.attempts} <= 8`),
  terminal: check('notification_fcm_outbox_terminal_check', sql`NOT (${table.sentAt} IS NOT NULL AND ${table.failedAt} IS NOT NULL)`),
}));
