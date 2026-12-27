import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

// Retain actor and target IDs after account deletion for administrative accountability.
export const adminUserSessionRevocations = pgTable('admin_user_session_revocations', {
  id: uuid('id').defaultRandom().primaryKey(),
  actorId: uuid('actor_id').notNull(),
  targetId: uuid('target_id').notNull(),
  revokedSessions: integer('revoked_sessions').notNull(),
  reason: varchar('reason', { length: 240 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
}, (table) => ({
  targetIndex: index('admin_user_session_revocations_target_idx').on(table.targetId, table.createdAt),
  actorIndex: index('admin_user_session_revocations_actor_idx').on(table.actorId, table.createdAt),
  auditOrder: index('admin_user_session_revocations_audit_order_idx').on(table.createdAt, table.id),
  countRange: check('admin_user_session_revocations_count_check', sql`${table.revokedSessions} >= 0`),
  distinctAccounts: check('admin_user_session_revocations_distinct_check', sql`${table.actorId} <> ${table.targetId}`),
  reasonRange: check('admin_user_session_revocations_reason_check', sql`length(trim(${table.reason})) BETWEEN 8 AND 240`),
}));
