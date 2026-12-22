import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { sharedBrowserSessions } from './shared-browser.schema.js';

export const sharedBrowserGatewayActivity = pgTable(
  'shared_browser_gateway_activity',
  {
    gatewayInstanceId: uuid('gateway_instance_id').notNull(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sharedBrowserSessions.id, { onDelete: 'cascade' }),
    active: boolean('active').notNull(),
    idleSince: timestamp('idle_since', { withTimezone: true, mode: 'date' }),
    leaseExpiresAt: timestamp('lease_expires_at', { withTimezone: true, mode: 'date' }),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    primaryKey: primaryKey({
      name: 'shared_browser_gateway_activity_pk',
      columns: [table.gatewayInstanceId, table.sessionId],
    }),
    sessionLookup: index('shared_browser_gateway_activity_session_idx').on(table.sessionId),
    activeLeaseExpiry: index('shared_browser_gateway_activity_active_expiry_idx')
      .on(table.sessionId, table.leaseExpiresAt)
      .where(sql`${table.active} = true`),
    leaseState: check(
      'shared_browser_gateway_activity_lease_state_check',
      sql`(
        (${table.active} = true AND ${table.idleSince} IS NULL AND ${table.leaseExpiresAt} IS NOT NULL) OR
        (${table.active} = false AND ${table.idleSince} IS NOT NULL AND ${table.leaseExpiresAt} IS NULL)
      )`,
    ),
  }),
);
