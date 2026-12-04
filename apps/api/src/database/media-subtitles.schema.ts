import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import { mediaAssets } from './media-library.schema.js';

export const mediaAssetSubtitles = pgTable(
  'media_asset_subtitles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    assetId: uuid('asset_id').notNull().references(() => mediaAssets.id, { onDelete: 'cascade' }),
    language: varchar('language', { length: 35 }).notNull(),
    label: varchar('label', { length: 64 }).notNull(),
    content: text('content').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
  },
  (table) => ({
    assetLanguageUnique: uniqueIndex('media_asset_subtitles_asset_language_unique').on(table.assetId, table.language),
    assetCreated: index('media_asset_subtitles_asset_created_idx').on(table.assetId, table.createdAt, table.id),
    languageFormat: check(
      'media_asset_subtitles_language_format_check',
      sql`${table.language} ~ '^[a-z]{2,3}(-[a-z0-9]{2,8}){0,4}$'`,
    ),
    labelNotBlank: check('media_asset_subtitles_label_not_blank_check', sql`length(trim(${table.label})) > 0`),
    labelSafe: check(
      'media_asset_subtitles_label_safe_check',
      sql`regexp_replace(${table.label}, '[' || chr(1) || '-' || chr(31) || chr(127) || ']', '', 'g') = ${table.label}`,
    ),
    sizeRange: check(
      'media_asset_subtitles_size_range_check',
      sql`${table.sizeBytes} BETWEEN 1 AND 524288`,
    ),
    contentSizeMatches: check(
      'media_asset_subtitles_content_size_matches_check',
      sql`octet_length(${table.content}) = ${table.sizeBytes} AND split_part(${table.content}, chr(10), 1) ~ '^WEBVTT([[:blank:]].*)?$' AND split_part(${table.content}, chr(10), 2) = ''`,
    ),
  }),
);
