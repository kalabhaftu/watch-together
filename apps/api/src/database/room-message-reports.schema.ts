import { sql } from 'drizzle-orm';
import { check, foreignKey, index, pgTable, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import type { RoomMessageReportReason, RoomMessageReportStatus } from '../../../../packages/contracts/room-message-reports.js';
import { users } from './identity.schema.js';
import { roomMessages, rooms } from './rooms.schema.js';

export const roomMessageReports = pgTable('room_message_reports', {
  id: uuid('id').defaultRandom().primaryKey(),
  roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
  messageId: uuid('message_id').notNull(),
  reporterId: uuid('reporter_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  reason: varchar('reason', { length: 20 }).$type<RoomMessageReportReason>().notNull(),
  details: varchar('details', { length: 500 }),
  status: varchar('status', { length: 16 }).$type<RoomMessageReportStatus>().notNull().default('open'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true, mode: 'date' }),
  reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
}, (table) => ({
  messageInRoom: foreignKey({
    name: 'room_message_reports_room_message_fk',
    columns: [table.roomId, table.messageId],
    foreignColumns: [roomMessages.roomId, roomMessages.id],
  }).onDelete('cascade'),
  reporterMessageUnique: uniqueIndex('room_message_reports_reporter_message_unique').on(table.reporterId, table.messageId),
  roomStatusCursor: index('room_message_reports_room_status_id_idx').on(table.roomId, table.status, table.id),
  messageIndex: index('room_message_reports_message_idx').on(table.messageId),
  reasonAllowed: check('room_message_reports_reason_check', sql`${table.reason} IN ('spam', 'harassment', 'inappropriate', 'other')`),
  statusAllowed: check('room_message_reports_status_check', sql`${table.status} IN ('open', 'resolved', 'dismissed')`),
  detailsBound: check('room_message_reports_details_bytes_check', sql`${table.details} IS NULL OR octet_length(${table.details}) <= 500`),
  reviewState: check('room_message_reports_review_state_check', sql`(${table.status} = 'open' AND ${table.reviewedAt} IS NULL AND ${table.reviewedBy} IS NULL) OR (${table.status} IN ('resolved', 'dismissed') AND ${table.reviewedAt} IS NOT NULL)`),
}));
