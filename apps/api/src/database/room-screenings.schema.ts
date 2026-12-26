import { sql } from 'drizzle-orm';
import { check, foreignKey, index, pgEnum, pgTable, primaryKey, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import { roomMembers, rooms } from './rooms.schema.js';

export const roomScreeningStatus = pgEnum('room_screening_status', ['scheduled', 'cancelled']);
export const roomScreeningRsvp = pgEnum('room_screening_rsvp', ['going', 'maybe', 'declined']);

export const roomScreenings = pgTable('room_screenings', {
  id: uuid('id').defaultRandom().primaryKey(),
  roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
  title: varchar('title', { length: 240 }).notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true, mode: 'date' }).notNull(),
  status: roomScreeningStatus('status').notNull().default('scheduled'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  cancelledAt: timestamp('cancelled_at', { withTimezone: true, mode: 'date' }),
}, (table) => ({
  roomIdUnique: uniqueIndex('room_screenings_room_id_id_unique').on(table.roomId, table.id),
  roomStarts: index('room_screenings_room_starts_idx').on(table.roomId, table.startsAt),
  due: index('room_screenings_due_idx').on(table.status, table.startsAt),
  titleNotBlank: check('room_screenings_title_not_blank_check', sql`length(trim(${table.title})) > 0`),
  cancelledConsistent: check('room_screenings_cancelled_consistent_check', sql`(${table.status} = 'cancelled') = (${table.cancelledAt} is not null)`),
}));

export const roomScreeningRsvps = pgTable('room_screening_rsvps', {
  roomId: uuid('room_id').notNull(),
  screeningId: uuid('screening_id').notNull(),
  userId: uuid('user_id').notNull(),
  response: roomScreeningRsvp('response').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  reminderProcessedAt: timestamp('reminder_processed_at', { withTimezone: true, mode: 'date' }),
}, (table) => ({
  key: primaryKey({ columns: [table.screeningId, table.userId] }),
  screening: foreignKey({
    columns: [table.roomId, table.screeningId],
    foreignColumns: [roomScreenings.roomId, roomScreenings.id],
    name: 'room_screening_rsvps_screening_fk',
  }).onDelete('cascade'),
  member: foreignKey({
    columns: [table.roomId, table.userId],
    foreignColumns: [roomMembers.roomId, roomMembers.userId],
    name: 'room_screening_rsvps_member_fk',
  }).onDelete('cascade'),
  pending: index('room_screening_rsvps_pending_idx').on(table.screeningId, table.reminderProcessedAt),
}));
