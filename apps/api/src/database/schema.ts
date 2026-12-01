import { sql } from 'drizzle-orm';
import {
  check,
  boolean,
  bigint,
  doublePrecision,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const authChallengePurpose = pgEnum('auth_challenge_purpose', [
  'verify_email',
  'reset_password',
]);

export const roomMemberRole = pgEnum('room_member_role', ['owner', 'member']);
export const dataSaverModeEnum = pgEnum('data_saver_mode', [
  'auto',
  'high',
  'balanced',
  'data-saver',
  'extreme',
]);

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    email: varchar('email', { length: 320 }).notNull(),
    passwordHash: text('password_hash').notNull(),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    emailUnique: uniqueIndex('users_email_lower_unique').on(sql`lower(${table.email})`),
    emailLowercase: check('users_email_lowercase_check', sql`${table.email} = lower(${table.email})`),
  }),
);

export const profiles = pgTable(
  'profiles',
  {
    userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
    username: varchar('username', { length: 24 }).notNull(),
    displayName: varchar('display_name', { length: 50 }).notNull(),
    bio: varchar('bio', { length: 160 }),
    showPresenceToFriends: boolean('show_presence_to_friends').notNull().default(true),
    customStatus: varchar('custom_status', { length: 80 }),
    dataSaverMode: dataSaverModeEnum('data_saver_mode').notNull().default('auto'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    usernameUnique: uniqueIndex('profiles_username_lower_unique').on(sql`lower(${table.username})`),
    usernameFormat: check(
      'profiles_username_format_check',
      sql`${table.username} ~ '^[a-z0-9_]{3,24}$'`,
    ),
    displayNameNotBlank: check(
      'profiles_display_name_not_blank_check',
      sql`length(trim(${table.displayName})) > 0`,
    ),
    customStatusValid: check(
      'profiles_custom_status_valid_check',
      sql`${table.customStatus} IS NULL OR (length(trim(${table.customStatus})) > 0 AND ${table.customStatus} !~ '[[:cntrl:]]')`,
    ),
  }),
);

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
    userOneId: uuid('user_one_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    userTwoId: uuid('user_two_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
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
    senderId: uuid('sender_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    sequence: bigint('sequence', { mode: 'number' }).notNull(),
    content: varchar('content', { length: 2_000 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    conversationSequenceUnique: uniqueIndex('direct_messages_conversation_sequence_unique')
      .on(table.conversationId, table.sequence),
    sequencePositive: check('direct_messages_sequence_positive_check', sql`${table.sequence} > 0`),
    contentNotBlank: check('direct_messages_content_not_blank_check', sql`length(trim(${table.content})) > 0`),
  }),
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => ({
    tokenHashUnique: uniqueIndex('sessions_token_hash_unique').on(table.tokenHash),
    tokenHashFormat: check(
      'sessions_token_hash_format_check',
      sql`${table.tokenHash} ~ '^[0-9a-f]{64}$'`,
    ),
    userExpiry: index('sessions_user_expiry_idx').on(table.userId, table.expiresAt),
    expiryAfterCreation: check('sessions_expiry_after_creation_check', sql`${table.expiresAt} > ${table.createdAt}`),
  }),
);

export const authChallenges = pgTable(
  'auth_challenges',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    purpose: authChallengePurpose('purpose').notNull(),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => ({
    tokenHashUnique: uniqueIndex('auth_challenges_token_hash_unique').on(table.tokenHash),
    userPurposeExpiry: index('auth_challenges_user_purpose_expiry_idx').on(
      table.userId,
      table.purpose,
      table.expiresAt,
    ),
    tokenHashFormat: check(
      'auth_challenges_token_hash_format_check',
      sql`${table.tokenHash} ~ '^[0-9a-f]{64}$'`,
    ),
    expiryAfterCreation: check(
      'auth_challenges_expiry_after_creation_check',
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),
  }),
);

export const authEmailOutbox = pgTable(
  'auth_email_outbox',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    purpose: authChallengePurpose('purpose').notNull(),
    tokenCiphertext: varchar('token_ciphertext', { length: 58 }).notNull(),
    tokenNonce: varchar('token_nonce', { length: 16 }).notNull(),
    tokenAuthTag: varchar('token_auth_tag', { length: 22 }).notNull(),
    attempts: smallint('attempts').notNull().default(0),
    availableAt: timestamp('available_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    claimedAt: timestamp('claimed_at', { withTimezone: true, mode: 'date' }),
    deliveredAt: timestamp('delivered_at', { withTimezone: true, mode: 'date' }),
    failedAt: timestamp('failed_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    claimable: index('auth_email_outbox_claimable_idx')
      .on(table.availableAt, table.claimedAt, table.createdAt)
      .where(sql`${table.deliveredAt} IS NULL AND ${table.failedAt} IS NULL`),
    userCreated: index('auth_email_outbox_user_created_idx').on(table.userId, table.createdAt),
    attemptsRange: check('auth_email_outbox_attempts_range_check', sql`${table.attempts} BETWEEN 0 AND 20`),
    encryptedTokenFormat: check(
      'auth_email_outbox_encrypted_token_format_check',
      sql`${table.tokenCiphertext} ~ '^[A-Za-z0-9_-]{58}$' AND ${table.tokenNonce} ~ '^[A-Za-z0-9_-]{16}$' AND ${table.tokenAuthTag} ~ '^[A-Za-z0-9_-]{22}$'`,
    ),
    terminalStateExclusive: check(
      'auth_email_outbox_terminal_state_exclusive_check',
      sql`${table.deliveredAt} IS NULL OR ${table.failedAt} IS NULL`,
    ),
  }),
);

export const rooms = pgTable(
  'rooms',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 80 }).notNull(),
    queueRevision: integer('queue_revision').notNull().default(0),
    messageSequence: bigint('message_sequence', { mode: 'number' }).notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    ownerCreated: index('rooms_owner_created_idx').on(table.ownerId, table.createdAt),
    nameNotBlank: check('rooms_name_not_blank_check', sql`length(trim(${table.name})) > 0`),
    queueRevisionNonNegative: check('rooms_queue_revision_non_negative_check', sql`${table.queueRevision} >= 0`),
    messageSequenceNonNegative: check(
      'rooms_message_sequence_non_negative_check',
      sql`${table.messageSequence} >= 0`,
    ),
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
    joinedAt: timestamp('joined_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    membershipPrimaryKey: primaryKey({ columns: [table.roomId, table.userId] }),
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
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    sequence: bigint('sequence', { mode: 'number' }).notNull(),
    content: varchar('content', { length: 2_000 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    roomSequenceUnique: uniqueIndex('room_messages_room_sequence_unique').on(table.roomId, table.sequence),
    sequencePositive: check('room_messages_sequence_positive_check', sql`${table.sequence} > 0`),
    contentNotBlank: check(
      'room_messages_content_not_blank_check',
      sql`length(trim(${table.content})) > 0`,
    ),
  }),
);

export const roomQueueItems = pgTable(
  'room_queue_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
    sourceUrl: text('source_url').notNull(),
    title: varchar('title', { length: 120 }).notNull(),
    position: integer('position').notNull(),
    addedByUserId: uuid('added_by_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    addedAt: timestamp('added_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    roomPositionUnique: uniqueIndex('room_queue_items_room_position_unique').on(table.roomId, table.position),
    roomIdAndIdUnique: uniqueIndex('room_queue_items_room_id_id_unique').on(table.roomId, table.id),
    positionNonNegative: check('room_queue_items_position_non_negative_check', sql`${table.position} >= 0`),
    titleNotBlank: check('room_queue_items_title_not_blank_check', sql`length(trim(${table.title})) > 0`),
  }),
);

export const roomWatchlistItems = pgTable(
  'room_watchlist_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
    sourceUrl: text('source_url').notNull(),
    title: varchar('title', { length: 120 }).notNull(),
    addedByUserId: uuid('added_by_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    addedAt: timestamp('added_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    roomAdded: index('room_watchlist_items_room_added_idx').on(table.roomId, table.addedAt, table.id),
    userAdded: index('room_watchlist_items_user_added_idx').on(table.addedByUserId, table.addedAt),
    titleNotBlank: check('room_watchlist_items_title_not_blank_check', sql`length(trim(${table.title})) > 0`),
  }),
);

export const userWatchlistItems = pgTable(
  'user_watchlist_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    sourceUrl: text('source_url').notNull(),
    title: varchar('title', { length: 120 }).notNull(),
    addedAt: timestamp('added_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    userAdded: index('user_watchlist_items_user_added_idx').on(table.userId, table.addedAt, table.id),
    titleNotBlank: check('user_watchlist_items_title_not_blank_check', sql`length(trim(${table.title})) > 0`),
  }),
);

export const userWatchHistory = pgTable(
  'user_watch_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    sourceUrl: text('source_url').notNull(),
    sourceHash: varchar('source_hash', { length: 64 }).notNull(),
    title: varchar('title', { length: 120 }).notNull(),
    positionMs: integer('position_ms').notNull(),
    durationMs: integer('duration_ms').notNull(),
    lastWatchedAt: timestamp('last_watched_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    userSourceUnique: uniqueIndex('user_watch_history_user_source_unique').on(table.userId, table.sourceHash),
    userRecent: index('user_watch_history_user_recent_idx').on(table.userId, table.lastWatchedAt, table.id),
    sourceHashFormat: check(
      'user_watch_history_source_hash_format_check',
      sql`${table.sourceHash} ~ '^[0-9a-f]{64}$'`,
    ),
    positionRange: check(
      'user_watch_history_position_range_check',
      sql`${table.positionMs} BETWEEN 0 AND 604800000`,
    ),
    durationRange: check(
      'user_watch_history_duration_range_check',
      sql`${table.durationMs} BETWEEN 0 AND 604800000`,
    ),
    titleNotBlank: check('user_watch_history_title_not_blank_check', sql`length(trim(${table.title})) > 0`),
  }),
);

export const roomPlayback = pgTable(
  'room_playback',
  {
    roomId: uuid('room_id').primaryKey().references(() => rooms.id, { onDelete: 'cascade' }),
    revision: integer('revision').notNull(),
    sourceUrl: text('source_url').notNull(),
    title: varchar('title', { length: 120 }).notNull(),
    positionMs: integer('position_ms').notNull().default(0),
    isPlaying: boolean('is_playing').notNull().default(false),
    playbackRate: doublePrecision('playback_rate').notNull().default(1),
    loop: boolean('loop').notNull().default(false),
    currentQueueItemId: uuid('current_queue_item_id'),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    currentItemBelongsToRoom: foreignKey({
      name: 'room_playback_current_item_room_fk',
      columns: [table.roomId, table.currentQueueItemId],
      foreignColumns: [roomQueueItems.roomId, roomQueueItems.id],
    }),
    revisionPositive: check('room_playback_revision_positive_check', sql`${table.revision} > 0`),
    positionRange: check(
      'room_playback_position_range_check',
      sql`${table.positionMs} BETWEEN 0 AND 604800000`,
    ),
    playbackRateRange: check(
      'room_playback_rate_range_check',
      sql`${table.playbackRate} BETWEEN 0.25 AND 2.0`,
    ),
    titleNotBlank: check('room_playback_title_not_blank_check', sql`length(trim(${table.title})) > 0`),
  }),
);

export const roomInvites = pgTable(
  'room_invites',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
    createdBy: uuid('created_by').notNull().references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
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

export const schema = {
  users,
  profiles,
  friendRequests,
  friendships,
  userBlocks,
  directConversations,
  directMessages,
  sessions,
  authChallenges,
  authEmailOutbox,
  rooms,
  userPresence,
  roomMembers,
  roomMessages,
  roomInvites,
  roomQueueItems,
  roomWatchlistItems,
  userWatchlistItems,
  userWatchHistory,
  roomPlayback,
};
