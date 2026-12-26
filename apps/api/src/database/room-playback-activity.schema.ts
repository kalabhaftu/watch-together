import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import type { RoomPlaybackActivityKind } from '../../../../packages/contracts/room-playback-activity.js';
import { rooms } from './rooms.schema.js';

export const roomPlaybackActivities = pgTable('room_playback_activities', {
  id: uuid('id').defaultRandom().primaryKey(),
  roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
  kind: varchar('kind', { length: 24 }).$type<RoomPlaybackActivityKind>().notNull(),
  positionMs: integer('position_ms'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
}, (table) => ({
  roomHistory: index('room_playback_activities_room_history_idx').on(table.roomId, table.createdAt.desc(), table.id.desc()),
  kindValid: check('room_playback_activities_kind_check', sql`${table.kind} IN (
    'source_changed', 'played', 'paused', 'seeked', 'rate_changed', 'queue_added', 'queue_removed', 'queue_moved', 'queue_selected'
  )`),
  positionRange: check('room_playback_activities_position_check', sql`${table.positionMs} IS NULL OR ${table.positionMs} BETWEEN 0 AND 604800000`),
}));
