import { sql } from 'drizzle-orm';
import { check, pgTable, primaryKey, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { users } from './identity.schema.js';
import { roomMessages } from './rooms.schema.js';

export const roomMessageReactions = pgTable(
  'room_message_reactions',
  {
    messageId: uuid('message_id').notNull().references(() => roomMessages.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    emoji: varchar('emoji', { length: 8 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    reactionPrimaryKey: primaryKey({ columns: [table.messageId, table.userId, table.emoji] }),
    emojiAllowed: check(
      'room_message_reactions_emoji_check',
      sql`${table.emoji} IN ('👍', '❤️', '😂', '🎉', '😮', '👀')`,
    ),
  }),
);
