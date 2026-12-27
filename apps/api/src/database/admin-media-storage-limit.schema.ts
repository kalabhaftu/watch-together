import { sql } from 'drizzle-orm';
import { bigint, check, index, integer, pgTable, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';

// A singleton policy can lower the deployment's hard cap. A null limit restores the hard cap.
export const adminMediaStoragePolicy = pgTable('admin_media_storage_policy', {
  id: integer('id').primaryKey(),
  limitBytes: bigint('limit_bytes', { mode: 'number' }),
  revision: integer('revision').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
}, (table) => ({
  singleton: check('admin_media_storage_policy_singleton', sql`${table.id} = 1`),
  limitRange: check('admin_media_storage_policy_limit_range', sql`${table.limitBytes} IS NULL OR ${table.limitBytes} BETWEEN 0 AND 9007199254740991`),
  revisionRange: check('admin_media_storage_policy_revision_range', sql`${table.revision} >= 0`),
}));

// Actor IDs are retained after account deletion so the audit history remains intact.
export const adminMediaStorageLimitAudit = pgTable('admin_media_storage_limit_audit', {
  id: uuid('id').defaultRandom().primaryKey(),
  actorId: uuid('actor_id').notNull(),
  revision: integer('revision').notNull(),
  previousLimitBytes: bigint('previous_limit_bytes', { mode: 'number' }),
  limitBytes: bigint('limit_bytes', { mode: 'number' }),
  reason: varchar('reason', { length: 500 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
}, (table) => ({
  revisionUnique: uniqueIndex('admin_media_storage_limit_audit_revision_unique').on(table.revision),
  auditOrder: index('admin_media_storage_limit_audit_order_idx').on(table.createdAt, table.id),
  revisionRange: check('admin_media_storage_limit_audit_revision_range', sql`${table.revision} > 0`),
}));
