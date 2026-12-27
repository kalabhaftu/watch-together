import { sql } from 'drizzle-orm';
import { boolean, check, index, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { rooms } from './rooms.schema.js';

export const adminRoomSuspensions = pgTable('admin_room_suspensions', {
  roomId: uuid('room_id').primaryKey().references(() => rooms.id, { onDelete: 'cascade' }),
  suspended: boolean('suspended').notNull(),
  reason: varchar('reason', { length: 240 }).notNull(),
  updatedBy: uuid('updated_by').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
}, (table) => ({
  reasonLength: check('admin_room_suspensions_reason_check', sql`length(trim(${table.reason})) BETWEEN 8 AND 240`),
}));

// Preserve action identifiers if the room or administrator is later deleted.
export const adminRoomSuspensionEvents = pgTable('admin_room_suspension_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  roomId: uuid('room_id').notNull(),
  actorId: uuid('actor_id').notNull(),
  suspended: boolean('suspended').notNull(),
  reason: varchar('reason', { length: 240 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
}, (table) => ({
  roomHistory: index('admin_room_suspension_events_room_idx').on(table.roomId, table.createdAt),
  auditOrder: index('admin_room_suspension_events_audit_order_idx').on(table.createdAt, table.id),
  reasonLength: check('admin_room_suspension_events_reason_check', sql`length(trim(${table.reason})) BETWEEN 8 AND 240`),
}));
