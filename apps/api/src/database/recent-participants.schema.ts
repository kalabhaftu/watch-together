import { sql } from 'drizzle-orm';
import { check, index, pgTable, primaryKey, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './identity.schema.js';

export const recentParticipants = pgTable('recent_participants', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  participantId: uuid('participant_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true, mode: 'date' }).notNull(),
}, (table) => ({
  pair: primaryKey({ columns: [table.userId, table.participantId] }),
  recent: index('recent_participants_user_seen_idx').on(table.userId, table.lastSeenAt),
  expiry: index('recent_participants_seen_idx').on(table.lastSeenAt),
  peer: index('recent_participants_peer_idx').on(table.participantId),
  notSelf: check('recent_participants_not_self_check', sql`${table.userId} <> ${table.participantId}`),
}));
