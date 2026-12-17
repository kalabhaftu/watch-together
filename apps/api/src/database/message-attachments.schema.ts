import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './identity.schema.js';
import { directConversations, directMessages } from './social.schema.js';
import { roomMessages, rooms } from './rooms.schema.js';

export const messageAttachmentStatus = pgEnum('message_attachment_status', [
  'uploading',
  'pending',
  'attached',
  'cleanup_pending',
]);

export const messageAttachments = pgTable(
  'message_attachments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
    roomId: uuid('room_id').references(() => rooms.id, { onDelete: 'cascade' }),
    conversationId: uuid('conversation_id').references(() => directConversations.id, { onDelete: 'cascade' }),
    roomMessageId: uuid('room_message_id'),
    directMessageId: uuid('direct_message_id'),
    position: smallint('position'),
    fileName: varchar('file_name', { length: 255 }).notNull(),
    mediaType: varchar('media_type', { length: 40 }),
    sizeBytes: integer('size_bytes').notNull(),
    sha256: varchar('sha256', { length: 64 }),
    status: messageAttachmentStatus('status').notNull().default('uploading'),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    ownerStateExpiry: index('message_attachments_owner_status_expiry_idx')
      .on(table.ownerId, table.status, table.expiresAt),
    roomParentPosition: uniqueIndex('message_attachments_room_parent_position_unique')
      .on(table.roomId, table.roomMessageId, table.position)
      .where(sql`${table.roomMessageId} IS NOT NULL`),
    conversationParentPosition: uniqueIndex('message_attachments_conversation_parent_position_unique')
      .on(table.conversationId, table.directMessageId, table.position)
      .where(sql`${table.directMessageId} IS NOT NULL`),
    roomMessage: foreignKey({
      name: 'message_attachments_room_message_fk',
      columns: [table.roomId, table.roomMessageId],
      foreignColumns: [roomMessages.roomId, roomMessages.id],
    }).onDelete('cascade'),
    directMessage: foreignKey({
      name: 'message_attachments_direct_message_fk',
      columns: [table.conversationId, table.directMessageId],
      foreignColumns: [directMessages.conversationId, directMessages.id],
    }).onDelete('cascade'),
    scope: check(
      'message_attachments_scope_check',
      sql`(${table.roomId} IS NOT NULL AND ${table.conversationId} IS NULL AND ${table.directMessageId} IS NULL) OR (${table.roomId} IS NULL AND ${table.conversationId} IS NOT NULL AND ${table.roomMessageId} IS NULL)`,
    ),
    parentState: check(
      'message_attachments_parent_state_check',
      sql`(${table.status} IN ('uploading', 'pending') AND ${table.roomMessageId} IS NULL AND ${table.directMessageId} IS NULL AND ${table.position} IS NULL) OR (${table.status} = 'attached' AND ((${table.roomId} IS NOT NULL AND ${table.roomMessageId} IS NOT NULL AND ${table.directMessageId} IS NULL) OR (${table.conversationId} IS NOT NULL AND ${table.directMessageId} IS NOT NULL AND ${table.roomMessageId} IS NULL)) AND ${table.position} IS NOT NULL AND ${table.position} BETWEEN 0 AND 4) OR (${table.status} = 'cleanup_pending' AND ((${table.roomId} IS NOT NULL AND ${table.roomMessageId} IS NOT NULL AND ${table.directMessageId} IS NULL) OR (${table.conversationId} IS NOT NULL AND ${table.directMessageId} IS NOT NULL AND ${table.roomMessageId} IS NULL)) AND ${table.position} IS NOT NULL AND ${table.position} BETWEEN 0 AND 4)`,
    ),
    expiryState: check(
      'message_attachments_expiry_state_check',
      sql`(${table.status} IN ('uploading', 'pending') AND ${table.expiresAt} IS NOT NULL) OR (${table.status} IN ('attached', 'cleanup_pending') AND ${table.expiresAt} IS NULL)`,
    ),
    mediaType: check(
      'message_attachments_media_type_check',
      sql`(${table.status} = 'uploading' AND ${table.mediaType} IS NULL) OR (${table.status} <> 'uploading' AND ${table.mediaType} IS NOT NULL AND ${table.mediaType} IN ('image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/octet-stream'))`,
    ),
    size: check('message_attachments_size_check', sql`${table.sizeBytes} BETWEEN 1 AND 4194304`),
    checksum: check(
      'message_attachments_sha256_check',
      sql`(${table.status} = 'uploading' AND ${table.sha256} IS NULL) OR (${table.status} <> 'uploading' AND ${table.sha256} IS NOT NULL AND ${table.sha256} ~ '^[0-9a-f]{64}$')`,
    ),
  }),
);
