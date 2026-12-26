import { sql } from 'drizzle-orm';
import {
  check,
  index,
  pgEnum,
  pgTable,
  smallint,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './identity.schema.js';

export const authChallengePurpose = pgEnum('auth_challenge_purpose', [
  'verify_email',
  'reset_password',
  'change_email',
]);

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
    pendingEmail: varchar('pending_email', { length: 320 }),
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
