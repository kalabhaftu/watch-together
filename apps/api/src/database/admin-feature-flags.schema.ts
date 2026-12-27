import { sql } from 'drizzle-orm';
import { boolean, check, index, integer, pgTable, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import type { AdminFeatureKey } from '../../../../packages/contracts/admin-feature-flags.js';

export const adminFeatureFlags = pgTable('admin_feature_flags', {
  key: varchar('key', { length: 32 }).$type<AdminFeatureKey>().primaryKey(),
  enabled: boolean('enabled').notNull(),
  revision: integer('revision').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
}, (table) => ({
  keyCheck: check('admin_feature_flags_key_check', sql`${table.key} IN ('room_creation', 'media_uploads')`),
  revisionCheck: check('admin_feature_flags_revision_check', sql`${table.revision} > 0`),
}));

// Keep actor identifiers after account deletion for administrative accountability.
export const adminFeatureFlagEvents = pgTable('admin_feature_flag_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  key: varchar('key', { length: 32 }).$type<AdminFeatureKey>().notNull(),
  actorId: uuid('actor_id').notNull(),
  enabled: boolean('enabled').notNull(),
  revision: integer('revision').notNull(),
  reason: varchar('reason', { length: 240 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
}, (table) => ({
  uniqueRevision: uniqueIndex('admin_feature_flag_events_key_revision_unique').on(table.key, table.revision),
  auditOrder: index('admin_feature_flag_events_audit_order_idx').on(table.createdAt, table.id),
  keyCheck: check('admin_feature_flag_events_key_check', sql`${table.key} IN ('room_creation', 'media_uploads')`),
  reasonCheck: check('admin_feature_flag_events_reason_check', sql`length(trim(${table.reason})) BETWEEN 8 AND 240`),
  revisionCheck: check('admin_feature_flag_events_revision_check', sql`${table.revision} > 0`),
}));
