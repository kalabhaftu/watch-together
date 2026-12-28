import { sql } from 'drizzle-orm';
import type {
  MediaProcessingAudioTrack,
  MediaProcessingErrorCode,
  MediaRenditionProfile,
} from '../../../../packages/contracts/media-processing.js';
import {
  bigint,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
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
    reservedOutputBytes: bigint('reserved_output_bytes', { mode: 'number' }).default(0).notNull(),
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
    reservedOutputBytesRange: check(
      'media_processing_jobs_reserved_output_bytes_range_check',
      sql`${table.reservedOutputBytes} BETWEEN 0 AND 2147483648`,
    ),
    reservedOutputBytesState: check(
      'media_processing_jobs_reserved_output_bytes_state_check',
      sql`${table.reservedOutputBytes} = 0 OR ${table.state} IN ('probing', 'cancel_requested')`,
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
      sql`${table.errorCode} IS NULL OR ${table.errorCode} IN ('probe_unavailable', 'invalid_media', 'unsupported_codec', 'probe_timeout', 'transcode_timeout', 'storage_limit', 'worker_error')`,
    ),
  }),
);

export const mediaAssetRenditions = pgTable(
  'media_asset_renditions',
  {
    ownerId: uuid('owner_id').notNull(),
    assetId: uuid('asset_id').notNull(),
    profile: varchar('profile', { length: 8 }).$type<MediaRenditionProfile>().notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    videoCodec: varchar('video_codec', { length: 16 }).notNull(),
    audioCodec: varchar('audio_codec', { length: 16 }),
    videoBitrateBps: bigint('video_bitrate_bps', { mode: 'number' }).notNull(),
    audioBitrateBps: bigint('audio_bitrate_bps', { mode: 'number' }),
    segmentCount: integer('segment_count').notNull(),
    audioTracks: jsonb('audio_tracks').$type<MediaProcessingAudioTrack[]>(),
    totalBytes: bigint('total_bytes', { mode: 'number' }).notNull(),
    storageKey: varchar('storage_key', { length: 200 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    primary: primaryKey({ columns: [table.assetId, table.profile] }),
    ownerAsset: foreignKey({
      columns: [table.ownerId, table.assetId],
      foreignColumns: [mediaAssets.ownerId, mediaAssets.id],
      name: 'media_asset_renditions_owner_asset_fk',
    }).onDelete('cascade'),
    storageKeyUnique: uniqueIndex('media_asset_renditions_storage_key_unique').on(table.storageKey),
    ownerAssetProfile: index('media_asset_renditions_owner_asset_idx').on(table.ownerId, table.assetId, table.profile),
    profileValid: check(
      'media_asset_renditions_profile_check',
      sql`${table.profile} IN ('144p', '240p', '360p', '480p', '720p', '1080p')`,
    ),
    dimensionsValid: check(
      'media_asset_renditions_dimensions_check',
      sql`${table.width} BETWEEN 2 AND CASE ${table.profile} WHEN '144p' THEN 256 WHEN '240p' THEN 426 WHEN '360p' THEN 640 WHEN '480p' THEN 854 WHEN '720p' THEN 1280 ELSE 1920 END AND ${table.height} BETWEEN 2 AND regexp_replace(${table.profile}, '[^0-9]', '', 'g')::integer AND ${table.width} % 2 = 0 AND ${table.height} % 2 = 0`,
    ),
    videoCodecValid: check('media_asset_renditions_video_codec_check', sql`${table.videoCodec} = 'h264'`),
    audioCodecValid: check(
      'media_asset_renditions_audio_codec_check',
      sql`${table.audioCodec} IS NULL OR ${table.audioCodec} = 'aac'`,
    ),
    videoBitrateRange: check(
      'media_asset_renditions_video_bitrate_range_check',
      sql`${table.videoBitrateBps} BETWEEN 1 AND 100000000`,
    ),
    audioBitrateRange: check(
      'media_asset_renditions_audio_bitrate_range_check',
      sql`${table.audioBitrateBps} IS NULL OR ${table.audioBitrateBps} BETWEEN 1 AND 10000000`,
    ),
    segmentCountRange: check(
      'media_asset_renditions_segment_count_range_check',
      sql`${table.segmentCount} BETWEEN 1 AND 14400`,
    ),
    audioTracksShape: check(
      'media_asset_renditions_audio_tracks_shape_check',
      sql`${table.audioTracks} IS NULL OR (${table.audioCodec} IS NOT DISTINCT FROM 'aac' AND jsonb_typeof(${table.audioTracks}) = 'array' AND jsonb_array_length(${table.audioTracks}) BETWEEN 1 AND 4)`,
    ),
    totalBytesRange: check(
      'media_asset_renditions_total_bytes_range_check',
      sql`${table.totalBytes} BETWEEN 1 AND 2147483648`,
    ),
    storageKeyShape: check(
      'media_asset_renditions_storage_key_shape_check',
      sql`${table.storageKey} = ${table.ownerId}::text || '/renditions/' || ${table.assetId}::text || '/' || ${table.profile}`,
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
    thumbnailWidth: integer('thumbnail_width').default(0).notNull(),
    thumbnailHeight: integer('thumbnail_height').default(0).notNull(),
    thumbnailBytes: integer('thumbnail_bytes').default(0).notNull(),
    renditionObjectAttemptId: uuid('rendition_object_attempt_id'),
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
    thumbnailBytesRange: check(
      'media_asset_metadata_thumbnail_bytes_range_check',
      sql`${table.thumbnailBytes} BETWEEN 0 AND 1048576`,
    ),
    thumbnailDimensions: check(
      'media_asset_metadata_thumbnail_dimensions_check',
      sql`(${table.thumbnailBytes} = 0 AND ${table.thumbnailWidth} = 0 AND ${table.thumbnailHeight} = 0) OR (${table.thumbnailBytes} BETWEEN 1 AND 1048576 AND ${table.thumbnailWidth} BETWEEN 2 AND 640 AND ${table.thumbnailHeight} BETWEEN 2 AND 640 AND ${table.thumbnailWidth} % 2 = 0 AND ${table.thumbnailHeight} % 2 = 0)`,
    ),
  }),
);
