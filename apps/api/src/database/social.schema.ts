import { sql } from 'drizzle-orm';
import {
  AnyPgColumn,
  bigint,
  check,
  index,
  pgTable,
  primaryKey,
  smallint,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './identity.schema.js';

export const friendRequests = pgTable(
  'friend_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    requesterId: uuid('requester_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    recipientId: uuid('recipient_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    directionUnique: uniqueIndex('friend_requests_direction_unique').on(table.requesterId, table.recipientId),
    recipientCreated: index('friend_requests_recipient_created_idx').on(table.recipientId, table.createdAt),
    requesterCreated: index('friend_requests_requester_created_idx').on(table.requesterId, table.createdAt),
    notSelf: check('friend_requests_not_self_check', sql`${table.requesterId} <> ${table.recipientId}`),
  }),
);

export const friendships = pgTable(
  'friendships',
  {
    userOneId: uuid('user_one_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    userTwoId: uuid('user_two_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    pairPrimaryKey: primaryKey({ columns: [table.userOneId, table.userTwoId] }),
    userOneCreated: index('friendships_user_one_created_idx').on(table.userOneId, table.createdAt),
    userTwoCreated: index('friendships_user_two_created_idx').on(table.userTwoId, table.createdAt),
    canonicalPair: check('friendships_canonical_pair_check', sql`${table.userOneId} < ${table.userTwoId}`),
  }),
);

export const userBlocks = pgTable(
  'user_blocks',
  {
    blockerId: uuid('blocker_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    blockedId: uuid('blocked_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    pairPrimaryKey: primaryKey({ columns: [table.blockerId, table.blockedId] }),
    blockerCreated: index('user_blocks_blocker_created_idx').on(table.blockerId, table.createdAt),
    blockedCreated: index('user_blocks_blocked_created_idx').on(table.blockedId, table.createdAt),
    notSelf: check('user_blocks_not_self_check', sql`${table.blockerId} <> ${table.blockedId}`),
  }),
);

export const directConversations = pgTable(
  'direct_conversations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userOneId: uuid('user_one_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
    userTwoId: uuid('user_two_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
    messageSequence: bigint('message_sequence', { mode: 'number' }).notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    pairUnique: uniqueIndex('direct_conversations_pair_unique').on(table.userOneId, table.userTwoId),
    userOneActivity: index('direct_conversations_user_one_activity_idx').on(table.userOneId, table.updatedAt),
    userTwoActivity: index('direct_conversations_user_two_activity_idx').on(table.userTwoId, table.updatedAt),
    canonicalPair: check('direct_conversations_canonical_pair_check', sql`${table.userOneId} < ${table.userTwoId}`),
    sequenceRange: check(
      'direct_conversations_sequence_range_check',
      sql`${table.messageSequence} BETWEEN 0 AND 9007199254740991`,
    ),
  }),
);

export const directMessages = pgTable(
  'direct_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    conversationId: uuid('conversation_id').notNull().references(() => directConversations.id, { onDelete: 'cascade' }),
    senderId: uuid('sender_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
    clientMessageId: uuid('client_message_id'),
    replyToMessageId: uuid('reply_to_message_id').references((): AnyPgColumn => directMessages.id, { onDelete: 'set null' }),
    sequence: bigint('sequence', { mode: 'number' }).notNull(),
    content: varchar('content', { length: 2_000 }).notNull(),
    attachmentCount: smallint('attachment_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    editedAt: timestamp('edited_at', { withTimezone: true, mode: 'date' }),
    deletedAt: timestamp('deleted_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => ({
    conversationSequenceUnique: uniqueIndex('direct_messages_conversation_sequence_unique')
      .on(table.conversationId, table.sequence),
    conversationMessageUnique: uniqueIndex('direct_messages_conversation_id_id_unique')
      .on(table.conversationId, table.id),
    retention: index('direct_messages_retention_idx').on(table.createdAt, table.id)
      .where(sql`${table.deletedAt} IS NULL`),
    contentSearch: index('direct_messages_content_search_idx')
      .using('gin', sql`to_tsvector('simple', ${table.content})`)
      .where(sql`${table.deletedAt} IS NULL`),
    senderClientMessageUnique: uniqueIndex('direct_messages_sender_client_message_unique')
      .on(table.conversationId, table.senderId, table.clientMessageId),
    sequencePositive: check('direct_messages_sequence_positive_check', sql`${table.sequence} > 0`),
    attachmentCountInRange: check('direct_messages_attachment_count_range_check', sql`${table.attachmentCount} BETWEEN 0 AND 5`),
    contentState: check(
      'direct_messages_content_state_check',
      sql`(${table.deletedAt} IS NULL AND (length(trim(${table.content})) > 0 OR ${table.attachmentCount} > 0)) OR (${table.deletedAt} IS NOT NULL AND ${table.content} = '' AND ${table.attachmentCount} = 0)`,
    ),
  }),
);

export const directMessageReadPositions = pgTable(
  'direct_message_read_positions',
  {
    conversationId: uuid('conversation_id').notNull().references(() => directConversations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    lastReadSequence: bigint('last_read_sequence', { mode: 'number' }).notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    conversationUserPrimaryKey: primaryKey({ columns: [table.conversationId, table.userId] }),
    sequenceRange: check(
      'direct_message_read_positions_sequence_range_check',
      sql`${table.lastReadSequence} BETWEEN 0 AND 9007199254740991`,
    ),
  }),
);
