import { sql } from 'drizzle-orm';
import { check, index, pgEnum, pgTable, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { users } from './identity.schema.js';
import { directConversations } from './social.schema.js';

export const directCallKind = pgEnum('direct_call_kind', ['audio', 'video']);
export const directCallStatus = pgEnum('direct_call_status', [
  'ringing', 'active', 'ended', 'declined', 'missed', 'cancelled',
]);

export const directCalls = pgTable('direct_calls', {
  id: uuid('id').primaryKey(),
  conversationId: uuid('conversation_id').notNull().references(() => directConversations.id, { onDelete: 'cascade' }),
  callerId: uuid('caller_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  calleeId: uuid('callee_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  kind: directCallKind('kind').notNull(),
  status: directCallStatus('status').notNull().default('ringing'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  acceptedAt: timestamp('accepted_at', { withTimezone: true, mode: 'date' }),
  endedAt: timestamp('ended_at', { withTimezone: true, mode: 'date' }),
  expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
  nextCheckAt: timestamp('next_check_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  providerCleanedAt: timestamp('provider_cleaned_at', { withTimezone: true, mode: 'date' }),
}, (table) => ({
  openConversation: uniqueIndex('direct_calls_open_conversation_unique').on(table.conversationId)
    .where(sql`${table.status} IN ('ringing', 'active')`),
  openCaller: index('direct_calls_open_caller_idx').on(table.callerId)
    .where(sql`${table.status} IN ('ringing', 'active')`),
  openCallee: index('direct_calls_open_callee_idx').on(table.calleeId)
    .where(sql`${table.status} IN ('ringing', 'active')`),
  maintenance: index('direct_calls_maintenance_idx').on(table.nextCheckAt),
  distinctParticipants: check('direct_calls_distinct_participants', sql`${table.callerId} <> ${table.calleeId}`),
}));
