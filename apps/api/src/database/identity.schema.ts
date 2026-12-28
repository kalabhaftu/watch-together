import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const dataSaverModeEnum = pgEnum('data_saver_mode', [
  'auto',
  'high',
  'balanced',
  'data-saver',
  'extreme',
  'audio-only',
]);

export const youtubeControlsModeEnum = pgEnum('youtube_controls_mode', [
  'watch',
  'native',
  'youtube',
]);

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    email: varchar('email', { length: 320 }),
    passwordHash: text('password_hash'),
    isGuest: boolean('is_guest').notNull().default(false),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true, mode: 'date' }),
    deletedAt: timestamp('deleted_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    emailUnique: uniqueIndex('users_email_lower_unique').on(sql`lower(${table.email})`),
    emailLowercase: check('users_email_lowercase_check', sql`${table.email} = lower(${table.email})`),
    credentialType: check('users_credential_type_check', sql`
      (${table.isGuest} AND ${table.email} IS NULL AND ${table.passwordHash} IS NULL AND ${table.emailVerifiedAt} IS NULL)
      OR (NOT ${table.isGuest} AND ${table.email} IS NOT NULL AND ${table.passwordHash} IS NOT NULL)
    `),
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
    findableByUsername: boolean('findable_by_username').notNull().default(true),
    customStatus: varchar('custom_status', { length: 80 }),
    dataSaverMode: dataSaverModeEnum('data_saver_mode').notNull().default('auto'),
    youtubeControlsMode: youtubeControlsModeEnum('youtube_controls_mode').notNull().default('watch'),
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

export const profilePhotos = pgTable(
  'profile_photos',
  {
    userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
    storageKey: varchar('storage_key', { length: 128 }).notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    sha256: varchar('sha256', { length: 64 }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    storageKeyUnique: uniqueIndex('profile_photos_storage_key_unique').on(table.storageKey),
    sizeRange: check(
      'profile_photos_size_range_check',
      sql`${table.sizeBytes} BETWEEN 57 AND 524288`,
    ),
    sha256Format: check(
      'profile_photos_sha256_format_check',
      sql`${table.sha256} ~ '^[a-f0-9]{64}$'`,
    ),
    storageKeyFormat: check(
      'profile_photos_storage_key_format_check',
      sql`${table.storageKey} ~ '^[0-9a-f-]{36}/profile-photos/[0-9a-f-]{36}\\.png$'`,
    ),
  }),
);
