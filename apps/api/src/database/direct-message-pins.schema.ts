import { foreignKey, index, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';
import { directMessages } from './social.schema.js';

export const directMessagePins = pgTable('direct_message_pins', {
  messageId: uuid('message_id').primaryKey(),
  conversationId: uuid('conversation_id').notNull(),
  pinnedAt: timestamp('pinned_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
}, (table) => ({
  messageInConversation: foreignKey({
    name: 'direct_message_pins_message_conversation_fk',
    columns: [table.conversationId, table.messageId],
    foreignColumns: [directMessages.conversationId, directMessages.id],
  }).onDelete('cascade'),
  conversationPinnedIndex: index('direct_message_pins_conversation_pinned_idx').on(table.conversationId, table.pinnedAt),
}));
