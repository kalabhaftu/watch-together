import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './identity.schema.js';
import { notificationKindEnum } from './notifications.schema.js';

export const notificationPushSubscriptions = pgTable(
  'notification_push_subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull(),
    endpointHash: varchar('endpoint_hash', { length: 64 }).notNull(),
    p256dh: text('p256dh').notNull(),
    authSecret: text('auth_secret').notNull(),
    expirationTime: timestamp('expiration_time', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    endpointHashUnique: uniqueIndex('notification_push_subscriptions_endpoint_hash_unique').on(table.endpointHash),
    endpointLength: check('notification_push_subscriptions_endpoint_length_check', sql`char_length(${table.endpoint}) <= 2048`),
    endpointHashLength: check('notification_push_subscriptions_endpoint_hash_length_check', sql`char_length(${table.endpointHash}) = 64`),
    userUpdated: index('notification_push_subscriptions_user_updated_idx').on(table.userId, table.updatedAt),
  }),
);

export const notificationPushOutbox = pgTable(
  'notification_push_outbox',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    kind: notificationKindEnum('kind').notNull(),
    dedupeBucket: timestamp('dedupe_bucket', { withTimezone: true, mode: 'date' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    availableAt: timestamp('available_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    claimedAt: timestamp('claimed_at', { withTimezone: true, mode: 'date' }),
    attempts: integer('attempts').notNull().default(0),
    deliveredSubscriptionIds: uuid('delivered_subscription_ids').array().notNull().default(sql`'{}'::uuid[]`),
    lastStatusCode: integer('last_status_code'),
    sentAt: timestamp('sent_at', { withTimezone: true, mode: 'date' }),
    failedAt: timestamp('failed_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => ({
    userBucketUnique: uniqueIndex('notification_push_outbox_user_kind_bucket_unique').on(
      table.userId,
      table.kind,
      table.dedupeBucket,
    ),
    available: index('notification_push_outbox_available_idx').on(
      table.availableAt,
      table.createdAt,
      table.claimedAt,
    ),
    attemptsRange: check('notification_push_outbox_attempts_range_check', sql`${table.attempts} >= 0 AND ${table.attempts} <= 8`),
    statusCodeRange: check(
      'notification_push_outbox_status_code_range_check',
      sql`${table.lastStatusCode} IS NULL OR (${table.lastStatusCode} >= 100 AND ${table.lastStatusCode} <= 599)`,
    ),
    oneTerminalState: check(
      'notification_push_outbox_terminal_state_check',
      sql`NOT (${table.sentAt} IS NOT NULL AND ${table.failedAt} IS NOT NULL)`,
    ),
  }),
);
