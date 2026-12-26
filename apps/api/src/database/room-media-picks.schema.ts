import { sql } from 'drizzle-orm';
import { check, foreignKey, integer, pgTable, primaryKey, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { rooms } from './rooms.schema.js';
import { roomWatchlistItems } from './watchlists.schema.js';

export const roomMediaPickStates = pgTable('room_media_pick_states', {
  roomId: uuid('room_id').primaryKey().references(() => rooms.id, { onDelete: 'cascade' }),
  revision: integer('revision').notNull().default(0),
}, (table) => ({ revisionRange: check('room_media_pick_states_revision_check', sql`${table.revision} >= 0`) }));

export const roomMediaPicks = pgTable('room_media_picks', {
  roomId: uuid('room_id').notNull().references(() => roomMediaPickStates.roomId, { onDelete: 'cascade' }),
  itemId: uuid('item_id').notNull(),
  position: integer('position').notNull(),
}, (table) => ({
  primary: primaryKey({ columns: [table.roomId, table.itemId] }),
  positionUnique: uniqueIndex('room_media_picks_room_position_unique').on(table.roomId, table.position),
  itemInRoom: foreignKey({ name: 'room_media_picks_room_item_fk', columns: [table.roomId, table.itemId],
    foreignColumns: [roomWatchlistItems.roomId, roomWatchlistItems.id] }).onDelete('cascade'),
  positionRange: check('room_media_picks_position_check', sql`${table.position} BETWEEN 0 AND 29`),
}));
