import { index, pgTable, primaryKey, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './identity.schema.js';
import { rooms } from './rooms.schema.js';

// A browser tab has its own lease so opening or leaving one room cannot erase
// presence in another room or in a second tab of the same room.
export const roomPresenceSessions = pgTable(
  'room_presence_sessions',
  {
    roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    clientId: uuid('client_id').notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    sessionKey: primaryKey({ columns: [table.roomId, table.userId, table.clientId] }),
    roomLastSeen: index('room_presence_sessions_room_last_seen_idx').on(table.roomId, table.lastSeenAt),
    userIndex: index('room_presence_sessions_user_idx').on(table.userId),
  }),
);
