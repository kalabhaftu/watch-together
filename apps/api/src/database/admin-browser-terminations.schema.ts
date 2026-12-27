import { sql } from 'drizzle-orm';
import { check, index, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { users } from './identity.schema.js';

// Session and room identifiers remain available for audit after their rows are deleted.
export const adminBrowserTerminations = pgTable('admin_browser_terminations', {
  id: uuid('id').defaultRandom().primaryKey(),
  actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
  sessionId: uuid('session_id').notNull(),
  roomId: uuid('room_id').notNull(),
  reason: varchar('reason', { length: 240 }).notNull(),
  outcome: varchar('outcome', { length: 16 }).notNull().default('pending'),
  requestedAt: timestamp('requested_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  resolvedAt: timestamp('resolved_at', { withTimezone: true, mode: 'date' }),
}, (table) => ({
  sessionHistory: index('admin_browser_terminations_session_idx').on(table.sessionId, table.requestedAt),
  actorHistory: index('admin_browser_terminations_actor_idx').on(table.actorId, table.requestedAt),
  auditOrder: index('admin_browser_terminations_audit_order_idx').on(table.requestedAt, table.id),
  reasonLength: check('admin_browser_terminations_reason_check', sql`length(trim(${table.reason})) BETWEEN 8 AND 240`),
  outcomeState: check('admin_browser_terminations_outcome_check', sql`
    (${table.outcome} = 'pending' AND ${table.resolvedAt} IS NULL) OR
    (${table.outcome} IN ('completed', 'failed') AND ${table.resolvedAt} IS NOT NULL)
  `),
}));
