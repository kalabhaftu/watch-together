import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './identity.schema.js';

export const mediaAssets = pgTable(
  'media_assets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    clientUploadId: uuid('client_upload_id').notNull(),
    fileName: varchar('file_name', { length: 180 }).notNull(),
    fileSizeBytes: bigint('file_size_bytes', { mode: 'number' }).notNull(),
    subtitleBytes: integer('subtitle_bytes').default(0).notNull(),
    derivedBytes: bigint('derived_bytes', { mode: 'number' }).default(0).notNull(),
    sha256: varchar('sha256', { length: 64 }).notNull(),
    storageKey: varchar('storage_key', { length: 160 }).notNull(),
    deleteAt: timestamp('delete_at', { withTimezone: true, mode: 'date' }),
    deleteRetryAt: timestamp('delete_retry_at', { withTimezone: true, mode: 'date' }),
    deleteClaimedAt: timestamp('delete_claimed_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    ownerCreated: index('media_assets_owner_created_idx').on(table.ownerId, table.createdAt, table.id),
    scheduledDeletion: index('media_assets_scheduled_deletion_idx')
      .on(table.deleteAt, table.id).where(sql`${table.deleteAt} IS NOT NULL OR ${table.deleteClaimedAt} IS NOT NULL`),
    ownerClientUploadUnique: uniqueIndex('media_assets_owner_client_upload_unique').on(
      table.ownerId,
      table.clientUploadId,
    ),
    ownerAssetUnique: uniqueIndex('media_assets_owner_id_id_unique').on(table.ownerId, table.id),
    storageKeyUnique: uniqueIndex('media_assets_storage_key_unique').on(table.storageKey),
    fileNameNotBlank: check('media_assets_file_name_not_blank_check', sql`length(trim(${table.fileName})) > 0`),
    fileSizeRange: check(
      'media_assets_file_size_range_check',
      sql`${table.fileSizeBytes} BETWEEN 1 AND 2147483648`,
    ),
    subtitleBytesRange: check(
      'media_assets_subtitle_bytes_range_check',
      sql`${table.subtitleBytes} BETWEEN 0 AND 4194304`,
    ),
    derivedBytesRange: check(
      'media_assets_derived_bytes_range_check',
      sql`${table.derivedBytes} BETWEEN 0 AND 2147483648`,
    ),
    sha256Format: check('media_assets_sha256_format_check', sql`${table.sha256} ~ '^[0-9a-f]{64}$'`),
  }),
);

export const mediaUploadSessions = pgTable(
  'media_upload_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    clientUploadId: uuid('client_upload_id').notNull(),
    fileName: varchar('file_name', { length: 180 }).notNull(),
    fileSizeBytes: bigint('file_size_bytes', { mode: 'number' }).notNull(),
    partSizeBytes: integer('part_size_bytes').notNull(),
    partCount: integer('part_count').notNull(),
    completionState: varchar('completion_state', { length: 16 })
      .$type<'uploading' | 'processing' | 'failed'>()
      .default('uploading')
      .notNull(),
    completionError: varchar('completion_error', { length: 32 })
      .$type<'part_missing' | 'invalid_container' | 'storage_error'>(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    ownerClientUploadUnique: uniqueIndex('media_upload_sessions_owner_client_upload_unique').on(
      table.ownerId,
      table.clientUploadId,
    ),
    ownerExpiry: index('media_upload_sessions_owner_expiry_idx').on(table.ownerId, table.expiresAt),
    expiry: index('media_upload_sessions_expiry_idx').on(table.expiresAt),
    completionQueue: index('media_upload_sessions_completion_queue_idx')
      .on(table.createdAt, table.id)
      .where(sql`${table.completionState} = 'processing'`),
    fileNameNotBlank: check(
      'media_upload_sessions_file_name_not_blank_check',
      sql`length(trim(${table.fileName})) > 0`,
    ),
    fileSizeRange: check(
      'media_upload_sessions_file_size_range_check',
      sql`${table.fileSizeBytes} BETWEEN 1 AND 2147483648`,
    ),
    partSizeFixed: check('media_upload_sessions_part_size_fixed_check', sql`${table.partSizeBytes} = 4194304`),
    partCountRange: check('media_upload_sessions_part_count_range_check', sql`${table.partCount} BETWEEN 1 AND 512`),
    partCountMatchesSize: check(
      'media_upload_sessions_part_count_matches_size_check',
      sql`${table.partCount} = ceil(${table.fileSizeBytes}::numeric / ${table.partSizeBytes})`,
    ),
    completionStateValid: check(
      'media_upload_sessions_completion_state_check',
      sql`${table.completionState} IN ('uploading', 'processing', 'failed')`,
    ),
    completionErrorValid: check(
      'media_upload_sessions_completion_error_check',
      sql`${table.completionError} IS NULL OR ${table.completionError} IN ('part_missing', 'invalid_container', 'storage_error')`,
    ),
  }),
);

export const mediaUploadParts = pgTable(
  'media_upload_parts',
  {
    uploadSessionId: uuid('upload_session_id')
      .notNull()
      .references(() => mediaUploadSessions.id, { onDelete: 'cascade' }),
    partNumber: integer('part_number').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    sha256: varchar('sha256', { length: 64 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    sessionPartPrimaryKey: primaryKey({ columns: [table.uploadSessionId, table.partNumber] }),
    partNumberRange: check('media_upload_parts_part_number_range_check', sql`${table.partNumber} BETWEEN 0 AND 511`),
    sizeRange: check('media_upload_parts_size_range_check', sql`${table.sizeBytes} BETWEEN 1 AND 4194304`),
    sha256Format: check('media_upload_parts_sha256_format_check', sql`${table.sha256} ~ '^[0-9a-f]{64}$'`),
  }),
);
