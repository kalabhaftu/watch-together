import { sql } from 'drizzle-orm';
import type { SharedBrowserScreenPreset } from '../../../../packages/contracts/shared-browser.js';
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './identity.schema.js';
import { rooms } from './rooms.schema.js';

export const sharedBrowserSessionStatus = pgEnum('shared_browser_session_status', [
  'starting',
  'running',
  'stopping',
  'ended',
  'failed',
]);
export const sharedBrowserGatewayPermission = pgEnum('shared_browser_gateway_permission', ['viewer', 'controller']);

export const sharedBrowserSessions = pgTable(
  'shared_browser_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
    initiatedByUserId: uuid('initiated_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    controllerUserId: uuid('controller_user_id').references(() => users.id, { onDelete: 'set null' }),
    requestId: uuid('request_id').notNull(),
    screenPreset: varchar('screen_preset', { length: 16 }).$type<SharedBrowserScreenPreset>(),
    requestedDurationSeconds: integer('requested_duration_seconds'),
    requestedCloudProfileId: varchar('requested_cloud_profile_id', { length: 32 }),
    supervisorSessionId: varchar('supervisor_session_id', { length: 128 }),
    status: sharedBrowserSessionStatus('status').default('starting').notNull(),
    revision: integer('revision').default(1).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    startedAt: timestamp('started_at', { withTimezone: true, mode: 'date' }),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => ({
    roomRequestUnique: uniqueIndex('shared_browser_sessions_room_request_unique').on(table.roomId, table.requestId),
    oneActiveSessionPerRoom: uniqueIndex('shared_browser_sessions_one_active_per_room_unique')
      .on(table.roomId)
      .where(sql`${table.status} IN ('starting', 'running', 'stopping')`),
    supervisorSessionUnique: uniqueIndex('shared_browser_sessions_supervisor_id_unique')
      .on(table.supervisorSessionId)
      .where(sql`${table.supervisorSessionId} IS NOT NULL`),
    roomCreated: index('shared_browser_sessions_room_created_idx').on(table.roomId, table.createdAt),
    expiry: index('shared_browser_sessions_status_expiry_idx').on(table.status, table.expiresAt),
    revisionPositive: check('shared_browser_sessions_revision_positive_check', sql`${table.revision} > 0`),
    screenPresetAllowed: check(
      'shared_browser_sessions_screen_preset_check',
      sql`${table.screenPreset} IS NULL OR ${table.screenPreset} IN ('960x540@15', '1280x720@30', '1920x1080@30')`,
    ),
    requestedDurationAllowed: check(
      'shared_browser_sessions_requested_duration_check',
      sql`${table.requestedDurationSeconds} IS NULL OR ${table.requestedDurationSeconds} BETWEEN 60 AND 86400`,
    ),
    requestedCloudProfileAllowed: check(
      'shared_browser_sessions_requested_cloud_profile_check',
      sql`${table.requestedCloudProfileId} IS NULL OR ${table.requestedCloudProfileId} ~ '^[a-z][a-z0-9-]{0,31}$'`,
    ),
    expiryAfterCreation: check(
      'shared_browser_sessions_expiry_after_creation_check',
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),
    lifecycleTimestamps: check(
      'shared_browser_sessions_lifecycle_timestamps_check',
      sql`(
        (${table.status} = 'starting' AND ${table.startedAt} IS NULL AND ${table.endedAt} IS NULL) OR
        (${table.status} = 'running' AND ${table.startedAt} IS NOT NULL AND ${table.endedAt} IS NULL) OR
        (${table.status} = 'stopping' AND ${table.endedAt} IS NULL) OR
        (${table.status} IN ('ended', 'failed') AND ${table.endedAt} IS NOT NULL)
      )`,
    ),
  }),
);

export const sharedBrowserGatewayGrants = pgTable(
  'shared_browser_gateway_grants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id').notNull().references(() => sharedBrowserSessions.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    permission: sharedBrowserGatewayPermission('permission').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    tokenHashUnique: uniqueIndex('shared_browser_gateway_grants_token_hash_unique').on(table.tokenHash),
    activeSessionUser: index('shared_browser_gateway_grants_active_session_user_idx')
      .on(table.sessionId, table.userId, table.expiresAt)
      .where(sql`${table.revokedAt} IS NULL`),
    tokenHashShape: check(
      'shared_browser_gateway_grants_token_hash_shape_check',
      sql`${table.tokenHash} ~ '^[0-9a-f]{64}$'`,
    ),
    expiryAfterCreation: check(
      'shared_browser_gateway_grants_expiry_after_creation_check',
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),
    revocationAfterCreation: check(
      'shared_browser_gateway_grants_revocation_after_creation_check',
      sql`${table.revokedAt} IS NULL OR ${table.revokedAt} >= ${table.createdAt}`,
    ),
  }),
);
