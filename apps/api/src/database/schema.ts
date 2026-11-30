import { sql } from 'drizzle-orm';
import {
  check,
  index,
  pgEnum,
  pgTable,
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

export const schema = { users, profiles, sessions, authChallenges };
