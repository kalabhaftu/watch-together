import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  foreignKey,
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

export const roomQueueItems = pgTable(
  'room_queue_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
    sourceUrl: text('source_url').notNull(),
    localFileName: varchar('local_file_name', { length: 255 }),
    title: varchar('title', { length: 120 }).notNull(),
    position: integer('position').notNull(),
    addedByUserId: uuid('added_by_user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
    addedAt: timestamp('added_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    roomPositionUnique: uniqueIndex('room_queue_items_room_position_unique').on(table.roomId, table.position),
    roomIdAndIdUnique: uniqueIndex('room_queue_items_room_id_id_unique').on(table.roomId, table.id),
    positionNonNegative: check('room_queue_items_position_non_negative_check', sql`${table.position} >= 0`),
    titleNotBlank: check('room_queue_items_title_not_blank_check', sql`length(trim(${table.title})) > 0`),
  }),
);

export const roomPlayback = pgTable(
  'room_playback',
  {
    roomId: uuid('room_id').primaryKey().references(() => rooms.id, { onDelete: 'cascade' }),
    revision: integer('revision').notNull(),
    sourceKind: varchar('source_kind', { length: 20 }).notNull().default('url'),
    sourceUrl: text('source_url'),
    sourceFingerprint: varchar('source_fingerprint', { length: 64 }),
    localFileName: varchar('local_file_name', { length: 255 }),
    streamSessionId: uuid('stream_session_id'),
    title: varchar('title', { length: 120 }).notNull(),
    positionMs: integer('position_ms').notNull().default(0),
    isPlaying: boolean('is_playing').notNull().default(false),
    playbackRate: doublePrecision('playback_rate').notNull().default(1),
    loop: boolean('loop').notNull().default(false),
    currentQueueItemId: uuid('current_queue_item_id'),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    currentItemBelongsToRoom: foreignKey({
      name: 'room_playback_current_item_room_fk',
      columns: [table.roomId, table.currentQueueItemId],
      foreignColumns: [roomQueueItems.roomId, roomQueueItems.id],
    }),
    revisionPositive: check('room_playback_revision_positive_check', sql`${table.revision} > 0`),
    sourceShape: check(
      'room_playback_source_shape_check',
      sql`(${table.sourceKind} = 'url' AND ${table.sourceUrl} IS NOT NULL AND ${table.sourceFingerprint} IS NULL) OR (${table.sourceKind} = 'local-file' AND ${table.sourceUrl} IS NULL AND ${table.sourceFingerprint} IS NOT NULL)`,
    ),
    sourceFingerprintFormat: check(
      'room_playback_source_fingerprint_format_check',
      sql`${table.sourceFingerprint} IS NULL OR ${table.sourceFingerprint} ~ '^[0-9a-f]{64}$'`,
    ),
    streamSessionRequiresLocalFile: check(
      'room_playback_stream_session_requires_local_file_check',
      sql`${table.streamSessionId} IS NULL OR ${table.sourceKind} = 'local-file'`,
    ),
    positionRange: check(
      'room_playback_position_range_check',
      sql`${table.positionMs} BETWEEN 0 AND 604800000`,
    ),
    playbackRateRange: check(
      'room_playback_rate_range_check',
      sql`${table.playbackRate} BETWEEN 0.25 AND 2.0`,
    ),
    titleNotBlank: check('room_playback_title_not_blank_check', sql`length(trim(${table.title})) > 0`),
  }),
);
