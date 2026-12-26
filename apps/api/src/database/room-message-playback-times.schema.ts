import { sql } from 'drizzle-orm';
import { check, integer, pgTable, uuid } from 'drizzle-orm/pg-core';
import { roomMessages } from './rooms.schema.js';

export const roomMessagePlaybackTimes = pgTable('room_message_playback_times', {
  messageId: uuid('message_id').primaryKey().references(() => roomMessages.id, { onDelete: 'cascade' }),
  positionMs: integer('position_ms').notNull(),
}, (table) => ({
  positionRange: check('room_message_playback_times_position_check', sql`${table.positionMs} BETWEEN 0 AND 604800000`),
}));
