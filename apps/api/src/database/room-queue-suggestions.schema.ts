import { foreignKey, index, pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { roomMembers, rooms } from './rooms.schema.js';

export const roomQueueSuggestions = pgTable('room_queue_suggestions', {
  id: uuid('id').defaultRandom().primaryKey(),
  roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
  addedByUserId: uuid('added_by_user_id').notNull(),
  sourceUrl: text('source_url').notNull(),
  title: varchar('title', { length: 120 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
}, (table) => ({
  member: foreignKey({
    columns: [table.roomId, table.addedByUserId],
    foreignColumns: [roomMembers.roomId, roomMembers.userId],
    name: 'room_queue_suggestions_member_fk',
  }).onDelete('cascade'),
  roomCreated: index('room_queue_suggestions_room_created_idx').on(table.roomId, table.createdAt),
}));
