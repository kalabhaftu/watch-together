import { sql } from 'drizzle-orm';
import { check, index, pgTable, primaryKey, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { users } from './identity.schema.js';
import { directMessages } from './social.schema.js';

export const directMessageReactions = pgTable(
  'direct_message_reactions',
  {
    messageId: uuid('message_id').notNull().references(() => directMessages.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    emoji: varchar('emoji', { length: 8 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    reactionPrimaryKey: primaryKey({ columns: [table.messageId, table.userId, table.emoji] }),
    userCreatedIndex: index('direct_message_reactions_user_created_idx').on(table.userId, table.createdAt, table.messageId),
    emojiAllowed: check('direct_message_reactions_emoji_check',
      sql`${table.emoji} IN ('👍', '❤️', '😂', '🎉', '😮', '👀')`),
  }),
);
