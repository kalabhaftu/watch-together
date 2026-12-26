import { sql } from 'drizzle-orm';
import { check, index, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import type { EscalationStatus } from '../../../../packages/contracts/room-report-escalations.js';
import { users } from './identity.schema.js';
import { roomMessageReports } from './room-message-reports.schema.js';

export const roomReportEscalations = pgTable('room_report_escalations', {
  reportId: uuid('report_id').primaryKey().references(() => roomMessageReports.id, { onDelete: 'cascade' }),
  escalatedBy: uuid('escalated_by').references(() => users.id, { onDelete: 'set null' }),
  note: varchar('note', { length: 500 }).notNull(),
  status: varchar('status', { length: 16 }).$type<EscalationStatus>().notNull().default('open'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true, mode: 'date' }),
  reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
}, (table) => ({
  statusCursor: index('room_report_escalations_status_report_idx').on(table.status, table.reportId),
  noteBound: check('room_report_escalations_note_check', sql`octet_length(${table.note}) BETWEEN 1 AND 500`),
  statusAllowed: check('room_report_escalations_status_check', sql`${table.status} IN ('open', 'resolved', 'dismissed')`),
  reviewState: check('room_report_escalations_review_state_check', sql`
    (${table.status} = 'open' AND ${table.reviewedAt} IS NULL AND ${table.reviewedBy} IS NULL) OR
    (${table.status} IN ('resolved', 'dismissed') AND ${table.reviewedAt} IS NOT NULL)
  `),
}));
