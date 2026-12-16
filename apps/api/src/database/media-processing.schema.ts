import { sql } from 'drizzle-orm';
import type { MediaProcessingErrorCode } from '../../../../packages/contracts/media-processing.js';
import {
  bigint,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { mediaAssets } from './media-library.schema.js';
import { users } from './identity.schema.js';

export const mediaProcessingJobs = pgTable(
  'media_processing_jobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    assetId: uuid('asset_id').notNull().references(() => mediaAssets.id, { onDelete: 'cascade' }),
    state: varchar('state', { length: 24 })
      .$type<'waiting_capacity' | 'queued' | 'probing' | 'ready' | 'failed' | 'cancel_requested' | 'canceled'>()
      .default('waiting_capacity')
      .notNull(),
    stage: varchar('stage', { length: 24 })
      .$type<'capacity' | 'dispatch' | 'probe' | 'transcode' | 'thumbnail' | 'finalize' | 'complete'>()
      .default('capacity')
      .notNull(),
    progressPercent: integer('progress_percent'),
    activeAttemptId: uuid('active_attempt_id'),
    attemptCount: integer('attempt_count').default(0).notNull(),
    dispatchAttemptCount: integer('dispatch_attempt_count').default(0).notNull(),
    nextDispatchAt: timestamp('next_dispatch_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    dispatchedAt: timestamp('dispatched_at', { withTimezone: true, mode: 'date' }),
    cancelRequestedAt: timestamp('cancel_requested_at', { withTimezone: true, mode: 'date' }),
    errorCode: varchar('error_code', { length: 48 }).$type<MediaProcessingErrorCode>(),
    startedAt: timestamp('started_at', { withTimezone: true, mode: 'date' }),
    completedAt: timestamp('completed_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    assetUnique: uniqueIndex('media_processing_jobs_asset_unique').on(table.assetId),
    ownerAsset: foreignKey({
      columns: [table.ownerId, table.assetId],
      foreignColumns: [mediaAssets.ownerId, mediaAssets.id],
      name: 'media_processing_jobs_owner_asset_fk',
    }).onDelete('cascade'),
    dispatchOrder: index('media_processing_jobs_dispatch_order_idx')
      .on(table.nextDispatchAt, table.createdAt, table.id)
      .where(sql`${table.state} IN ('waiting_capacity', 'queued')`),
    ownerState: index('media_processing_jobs_owner_state_idx').on(table.ownerId, table.state, table.createdAt),
    stateValid: check(
      'media_processing_jobs_state_check',
      sql`${table.state} IN ('waiting_capacity', 'queued', 'probing', 'ready', 'failed', 'cancel_requested', 'canceled')`,
    ),
    stageValid: check(
      'media_processing_jobs_stage_check',
      sql`${table.stage} IN ('capacity', 'dispatch', 'probe', 'transcode', 'thumbnail', 'finalize', 'complete')`,
    ),
    progressRange: check(
      'media_processing_jobs_progress_range_check',
      sql`${table.progressPercent} IS NULL OR ${table.progressPercent} BETWEEN 0 AND 100`,
    ),
    attemptCountRange: check(
      'media_processing_jobs_attempt_count_range_check',
      sql`${table.attemptCount} BETWEEN 0 AND 100000`,
    ),
    dispatchAttemptCountRange: check(
      'media_processing_jobs_dispatch_attempt_count_range_check',
      sql`${table.dispatchAttemptCount} BETWEEN 0 AND 100000`,
    ),
    errorCodeSafe: check(
      'media_processing_jobs_error_code_valid_check',
      sql`${table.errorCode} IS NULL OR ${table.errorCode} IN ('probe_unavailable', 'invalid_media', 'unsupported_codec', 'probe_timeout', 'worker_error')`,
    ),
  }),
);

export const mediaAssetMetadata = pgTable(
  'media_asset_metadata',
  {
    assetId: uuid('asset_id').primaryKey().references(() => mediaAssets.id, { onDelete: 'cascade' }),
    durationMs: bigint('duration_ms', { mode: 'number' }).notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    videoCodec: varchar('video_codec', { length: 64 }).notNull(),
    audioCodec: varchar('audio_codec', { length: 64 }),
    videoBitrateBps: bigint('video_bitrate_bps', { mode: 'number' }),
    audioBitrateBps: bigint('audio_bitrate_bps', { mode: 'number' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    durationRange: check(
      'media_asset_metadata_duration_range_check',
      sql`${table.durationMs} BETWEEN 1 AND 9007199254740991`,
    ),
    dimensionsRange: check(
      'media_asset_metadata_dimensions_range_check',
      sql`${table.width} BETWEEN 1 AND 16384 AND ${table.height} BETWEEN 1 AND 16384`,
    ),
    videoCodecSafe: check(
      'media_asset_metadata_video_codec_safe_check',
      sql`${table.videoCodec} ~ '^[A-Za-z0-9_.+-]{1,64}$'`,
    ),
    audioCodecSafe: check(
      'media_asset_metadata_audio_codec_safe_check',
      sql`${table.audioCodec} IS NULL OR ${table.audioCodec} ~ '^[A-Za-z0-9_.+-]{1,64}$'`,
    ),
    videoBitrateRange: check(
      'media_asset_metadata_video_bitrate_range_check',
      sql`${table.videoBitrateBps} IS NULL OR ${table.videoBitrateBps} BETWEEN 1 AND 9007199254740991`,
    ),
    audioBitrateRange: check(
      'media_asset_metadata_audio_bitrate_range_check',
      sql`${table.audioBitrateBps} IS NULL OR ${table.audioBitrateBps} BETWEEN 1 AND 9007199254740991`,
    ),
  }),
);
