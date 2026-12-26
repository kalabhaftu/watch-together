import { sql } from 'drizzle-orm';
import { check, foreignKey, integer, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import { roomQueueItems } from './playback.schema.js';

export const roomQueueSubtitles = pgTable('room_queue_subtitles', {
  id: uuid('id').defaultRandom().primaryKey(),
  roomId: uuid('room_id').notNull(),
  queueItemId: uuid('queue_item_id').notNull(),
  language: varchar('language', { length: 35 }).notNull(),
  label: varchar('label', { length: 64 }).notNull(),
  content: text('content').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
}, (table) => ({
  queueItem: foreignKey({ columns: [table.roomId, table.queueItemId], foreignColumns: [roomQueueItems.roomId, roomQueueItems.id] }).onDelete('cascade'),
  languageUnique: uniqueIndex('room_queue_subtitles_language_unique').on(table.queueItemId, table.language),
  sizeRange: check('room_queue_subtitles_size_range', sql`${table.sizeBytes} BETWEEN 1 AND 524288 AND octet_length(${table.content}) = ${table.sizeBytes}`),
}));
