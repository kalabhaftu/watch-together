import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { rooms } from './rooms.schema.js';
import { users } from './identity.schema.js';

export const roomWatchlistItems = pgTable(
  'room_watchlist_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
    sourceUrl: text('source_url').notNull(),
    title: varchar('title', { length: 120 }).notNull(),
    addedByUserId: uuid('added_by_user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
    addedAt: timestamp('added_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    roomAdded: index('room_watchlist_items_room_added_idx').on(table.roomId, table.addedAt, table.id),
    roomItemUnique: uniqueIndex('room_watchlist_items_room_id_id_unique').on(table.roomId, table.id),
    userAdded: index('room_watchlist_items_user_added_idx').on(table.addedByUserId, table.addedAt),
    titleNotBlank: check('room_watchlist_items_title_not_blank_check', sql`length(trim(${table.title})) > 0`),
  }),
);

export const userWatchlistItems = pgTable(
  'user_watchlist_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    sourceUrl: text('source_url').notNull(),
    title: varchar('title', { length: 120 }).notNull(),
    addedAt: timestamp('added_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    userAdded: index('user_watchlist_items_user_added_idx').on(table.userId, table.addedAt, table.id),
    titleNotBlank: check('user_watchlist_items_title_not_blank_check', sql`length(trim(${table.title})) > 0`),
  }),
);

export const userWatchHistory = pgTable(
  'user_watch_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    sourceUrl: text('source_url').notNull(),
    sourceHash: varchar('source_hash', { length: 64 }).notNull(),
    title: varchar('title', { length: 120 }).notNull(),
    positionMs: integer('position_ms').notNull(),
    durationMs: integer('duration_ms').notNull(),
    lastWatchedAt: timestamp('last_watched_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    userSourceUnique: uniqueIndex('user_watch_history_user_source_unique').on(table.userId, table.sourceHash),
    userRecent: index('user_watch_history_user_recent_idx').on(table.userId, table.lastWatchedAt, table.id),
    sourceHashFormat: check(
      'user_watch_history_source_hash_format_check',
      sql`${table.sourceHash} ~ '^[0-9a-f]{64}$'`,
    ),
    positionRange: check(
      'user_watch_history_position_range_check',
      sql`${table.positionMs} BETWEEN 0 AND 604800000`,
    ),
    durationRange: check(
      'user_watch_history_duration_range_check',
      sql`${table.durationMs} BETWEEN 0 AND 604800000`,
    ),
    titleNotBlank: check('user_watch_history_title_not_blank_check', sql`length(trim(${table.title})) > 0`),
  }),
);
