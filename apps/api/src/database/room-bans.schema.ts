import {
  index,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './identity.schema.js';
import { rooms } from './rooms.schema.js';

export const roomBans = pgTable(
  'room_bans',
  {
    roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    bannedBy: uuid('banned_by').references(() => users.id, { onDelete: 'set null' }),
    bannedAt: timestamp('banned_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    roomUserPrimaryKey: primaryKey({ columns: [table.roomId, table.userId] }),
    userBanned: index('room_bans_user_banned_idx').on(table.userId, table.bannedAt),
  }),
);
