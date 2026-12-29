import { sql } from 'drizzle-orm';
import { check, pgTable, primaryKey, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { users } from './identity.schema.js';
import { roomMessages } from './rooms.schema.js';

export const roomMessageReactions = pgTable(
  'room_message_reactions',
  {
    messageId: uuid('message_id').notNull().references(() => roomMessages.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    emoji: varchar('emoji', { length: 32 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    reactionPrimaryKey: primaryKey({ columns: [table.messageId, table.userId, table.emoji] }),
    emojiAllowed: check(
      'room_message_reactions_emoji_check',
      sql`char_length(${table.emoji}) BETWEEN 1 AND 32`,
    ),
  }),
);
