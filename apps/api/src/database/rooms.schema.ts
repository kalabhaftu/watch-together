import { sql } from 'drizzle-orm';
import { DEFAULT_ROOM_CAPACITY, MIN_ROOM_CAPACITY, MAX_ROOM_CAPACITY } from '../../../../packages/contracts/room-capacity.js';
import {
  AnyPgColumn,
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './identity.schema.js';

export const roomMemberRole = pgEnum('room_member_role', ['owner', 'member']);
export const roomActivityType = pgEnum('room_activity_type', [
  'room_created',
  'member_joined',
  'member_left',
  'member_removed',
  'member_banned',
  'member_unbanned',
  'room_details_updated',
  'targeted_invite_created',
  'invite_created',
  'invite_revoked',
  'room_locked',
  'room_unlocked',
  'capacity_changed',
  'ownership_transferred',
  'password_set',
  'password_changed',
  'password_removed',
]);

export const rooms = pgTable(
  'rooms',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 80 }).notNull(),
    description: varchar('description', { length: 500 }).notNull().default(''),
    titleColor: varchar('title_color', { length: 7 }),
    locked: boolean('locked').notNull().default(false),
    friendsOnly: boolean('friends_only').notNull().default(false),
    memberPlaybackEnabled: boolean('member_playback_enabled').notNull().default(false),
    bufferingPauseEnabled: boolean('buffering_pause_enabled').notNull().default(false),
    lastBufferingPauseAt: timestamp('last_buffering_pause_at', { withTimezone: true, mode: 'date' }),
    chatEnabled: boolean('chat_enabled').notNull().default(true),
    maxMembers: integer('max_members').notNull().default(DEFAULT_ROOM_CAPACITY),
    passwordHash: varchar('password_hash', { length: 160 }),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }),
    queueRevision: integer('queue_revision').notNull().default(0),
    messageSequence: bigint('message_sequence', { mode: 'number' }).notNull().default(0),
    activitySequence: bigint('activity_sequence', { mode: 'number' }).notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    ownerCreated: index('rooms_owner_created_idx').on(table.ownerId, table.createdAt),
    expiration: index('rooms_expiration_idx').on(table.expiresAt).where(sql`${table.expiresAt} IS NOT NULL`),
    nameNotBlank: check('rooms_name_not_blank_check', sql`length(trim(${table.name})) > 0`),
    titleColorFormat: check('rooms_title_color_format_check', sql`${table.titleColor} IS NULL OR ${table.titleColor} ~ '^#[0-9A-F]{6}$'`),
    memberLimitInRange: check('rooms_max_members_range_check',
      sql`${table.maxMembers} BETWEEN ${sql.raw(String(MIN_ROOM_CAPACITY))} AND ${sql.raw(String(MAX_ROOM_CAPACITY))}`),
    queueRevisionNonNegative: check('rooms_queue_revision_non_negative_check', sql`${table.queueRevision} >= 0`),
    messageSequenceNonNegative: check(
      'rooms_message_sequence_non_negative_check',
      sql`${table.messageSequence} >= 0`,
    ),
    activitySequenceNonNegative: check(
      'rooms_activity_sequence_non_negative_check',
      sql`${table.activitySequence} >= 0`,
    ),
  }),
);

export const roomActivity = pgTable(
  'room_activity',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
    sequence: bigint('sequence', { mode: 'number' }).notNull(),
    type: roomActivityType('type').notNull(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    subjectId: uuid('subject_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    roomSequenceUnique: uniqueIndex('room_activity_room_sequence_unique').on(table.roomId, table.sequence),
    roomSequenceRecent: index('room_activity_room_sequence_recent_idx').on(table.roomId, table.sequence.desc()),
    sequencePositive: check('room_activity_sequence_positive_check', sql`${table.sequence} > 0`),
  }),
);

export const userPresence = pgTable(
  'user_presence',
  {
    userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
    roomId: uuid('room_id').references(() => rooms.id, { onDelete: 'set null' }),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    roomLastSeen: index('user_presence_room_last_seen_idx').on(table.roomId, table.lastSeenAt),
    lastSeen: index('user_presence_last_seen_idx').on(table.lastSeenAt),
  }),
);

export const roomMembers = pgTable(
  'room_members',
  {
    roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    role: roomMemberRole('role').notNull().default('member'),
    isModerator: boolean('is_moderator').notNull().default(false),
    isFavorite: boolean('is_favorite').notNull().default(false),
    joinedSequence: bigint('joined_sequence', { mode: 'number' }).notNull().default(0),
    lastReadSequence: bigint('last_read_sequence', { mode: 'number' }).notNull().default(0),
    lastReadAt: timestamp('last_read_at', { withTimezone: true, mode: 'date' }),
    joinedAt: timestamp('joined_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    membershipPrimaryKey: primaryKey({ columns: [table.roomId, table.userId] }),
    ownerIsNotModerator: check('room_members_owner_not_moderator_check', sql`${table.role} <> 'owner' OR NOT ${table.isModerator}`),
    readSequenceNonNegative: check('room_members_read_sequence_non_negative_check', sql`${table.joinedSequence} >= 0 AND ${table.lastReadSequence} >= ${table.joinedSequence}`),
    userJoined: index('room_members_user_joined_idx').on(table.userId, table.joinedAt),
    roomJoined: index('room_members_room_joined_idx').on(table.roomId, table.joinedAt),
    oneOwnerPerRoom: uniqueIndex('room_members_one_owner_unique')
      .on(table.roomId)
      .where(sql`${table.role} = 'owner'`),
  }),
);

export const roomMessages = pgTable(
  'room_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
    clientMessageId: uuid('client_message_id'),
    replyToMessageId: uuid('reply_to_message_id').references((): AnyPgColumn => roomMessages.id, { onDelete: 'set null' }),
    sequence: bigint('sequence', { mode: 'number' }).notNull(),
    content: varchar('content', { length: 2_000 }).notNull(),
    attachmentCount: smallint('attachment_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    editedAt: timestamp('edited_at', { withTimezone: true, mode: 'date' }),
    deletedAt: timestamp('deleted_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => ({
    roomSequenceUnique: uniqueIndex('room_messages_room_sequence_unique').on(table.roomId, table.sequence),
    roomMessageIdUnique: uniqueIndex('room_messages_room_id_id_unique').on(table.roomId, table.id),
    roomUserClientMessageUnique: uniqueIndex('room_messages_room_user_client_message_id_unique').on(
      table.roomId,
      table.userId,
      table.clientMessageId,
    ),
    retention: index('room_messages_retention_idx').on(table.createdAt, table.id)
      .where(sql`${table.deletedAt} IS NULL`),
    contentSearch: index('room_messages_content_search_idx')
      .using('gin', sql`to_tsvector('simple', ${table.content})`)
      .where(sql`${table.deletedAt} IS NULL`),
    sequencePositive: check('room_messages_sequence_positive_check', sql`${table.sequence} > 0`),
    attachmentCountInRange: check('room_messages_attachment_count_range_check', sql`${table.attachmentCount} BETWEEN 0 AND 5`),
    contentNotBlank: check(
      'room_messages_content_not_blank_check',
      sql`(${table.deletedAt} IS NULL AND (length(trim(${table.content})) > 0 OR ${table.attachmentCount} > 0)) OR (${table.deletedAt} IS NOT NULL AND ${table.content} = '' AND ${table.attachmentCount} = 0)`,
    ),
  }),
);

export const roomMessagePins = pgTable(
  'room_message_pins',
  {
    roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
    messageId: uuid('message_id').notNull(),
    pinnedBy: uuid('pinned_by').references(() => users.id, { onDelete: 'set null' }),
    pinnedAt: timestamp('pinned_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    primaryKey: primaryKey({ columns: [table.roomId, table.messageId] }),
    roomMessageUnique: uniqueIndex('room_message_pins_message_unique').on(table.messageId),
    roomPinnedAt: index('room_message_pins_room_pinned_at_idx').on(table.roomId, table.pinnedAt),
    messageInRoom: foreignKey({
      name: 'room_message_pins_room_message_fk',
      columns: [table.roomId, table.messageId],
      foreignColumns: [roomMessages.roomId, roomMessages.id],
    }).onDelete('cascade'),
  }),
);

export const roomInvites = pgTable(
  'room_invites',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
    createdBy: uuid('created_by').notNull().references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    allowGuests: boolean('allow_guests').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    maxUses: smallint('max_uses').notNull(),
    uses: integer('uses').notNull().default(0),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => ({
    tokenHashUnique: uniqueIndex('room_invites_token_hash_unique').on(table.tokenHash),
    tokenHashFormat: check(
      'room_invites_token_hash_format_check',
      sql`${table.tokenHash} ~ '^[0-9a-f]{64}$'`,
    ),
    roomCreated: index('room_invites_room_created_idx').on(table.roomId, table.createdAt),
    expiryAfterCreation: check('room_invites_expiry_after_creation_check', sql`${table.expiresAt} > ${table.createdAt}`),
    usesWithinLimit: check(
      'room_invites_uses_within_limit_check',
      sql`${table.maxUses} BETWEEN 1 AND 50 AND ${table.uses} BETWEEN 0 AND ${table.maxUses}`,
    ),
  }),
);

export const roomGuestSessions = pgTable(
  'room_guest_sessions',
  {
    tokenHash: varchar('token_hash', { length: 64 }).primaryKey(),
    inviteId: uuid('invite_id').notNull().references(() => roomInvites.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
  },
  (table) => ({
    invite: index('room_guest_sessions_invite_idx').on(table.inviteId),
    tokenHashFormat: check('room_guest_sessions_token_hash_check', sql`${table.tokenHash} ~ '^[0-9a-f]{64}$'`),
    expiryAfterCreation: check('room_guest_sessions_expiry_check', sql`${table.expiresAt} > ${table.createdAt}`),
  }),
);
