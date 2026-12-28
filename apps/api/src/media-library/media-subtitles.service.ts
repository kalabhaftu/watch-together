import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { and, count, desc, eq, isNull, sql } from 'drizzle-orm';
import {
  MAX_MEDIA_LIBRARY_BYTES,
  MAX_MEDIA_ASSET_SUBTITLE_BYTES,
  MAX_SHARED_SUBTITLE_BYTES,
  MAX_SHARED_SUBTITLES_PER_ASSET,
} from '../../../../packages/contracts/media-library.js';
import type { SharedSubtitleInput } from '../../../../packages/contracts/subtitles.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { users } from '../database/identity.schema.js';
import { mediaAssetSubtitles, mediaAssets } from '../database/schema.js';
import { readMediaStorageUsage } from './media-storage-usage.js';
import { reservePrivateMediaStorage } from '../media-storage/media-storage-quota.js';

const SUBTITLE_WRITES_PER_HOUR = 120;

function isSubtitleEligibleFile(fileName: string): boolean {
  return /\.(?:mp4|webm)$/i.test(fileName);
}

function trackView(row: {
  id: string;
  language: string;
  label: string;
  sizeBytes: number;
  createdAt: Date;
}) {
  return {
    id: row.id,
    language: row.language,
    label: row.label,
    sizeBytes: row.sizeBytes,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class MediaSubtitlesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  // Check before spending provider quota. create() repeats authorization under lock.
  async assertImportEligible(ownerId: string, assetId: string, language: string): Promise<void> {
    const [asset] = await this.database.db.select({ fileName: mediaAssets.fileName, subtitleBytes: mediaAssets.subtitleBytes })
      .from(mediaAssets)
      .innerJoin(users, and(eq(users.id, mediaAssets.ownerId), isNull(users.deletedAt)))
      .where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.ownerId, ownerId))).limit(1);
    if (!asset || !isSubtitleEligibleFile(asset.fileName)) {
      throw new NotFoundException('Media library item is not available for shared subtitles.');
    }
    const [usage] = await this.database.db.select({ count: count() }).from(mediaAssetSubtitles)
      .where(eq(mediaAssetSubtitles.assetId, assetId));
    const [existing] = await this.database.db.select({ id: mediaAssetSubtitles.id }).from(mediaAssetSubtitles)
      .where(and(eq(mediaAssetSubtitles.assetId, assetId), eq(mediaAssetSubtitles.language, language))).limit(1);
    if (existing || asset.subtitleBytes >= MAX_MEDIA_ASSET_SUBTITLE_BYTES || (usage?.count ?? 0) >= MAX_SHARED_SUBTITLES_PER_ASSET) {
      throw new ConflictException('A subtitle for this language exists or the item is full.');
    }
  }

  async list(ownerId: string, assetId: string) {
    await this.requireOwnedAsset(ownerId, assetId);
    const rows = await this.database.db
      .select({
        id: mediaAssetSubtitles.id,
        language: mediaAssetSubtitles.language,
        label: mediaAssetSubtitles.label,
        sizeBytes: mediaAssetSubtitles.sizeBytes,
        createdAt: mediaAssetSubtitles.createdAt,
      })
      .from(mediaAssetSubtitles)
      .where(eq(mediaAssetSubtitles.assetId, assetId))
      .orderBy(desc(mediaAssetSubtitles.createdAt), desc(mediaAssetSubtitles.id));
    return { items: rows.map(trackView) };
  }

  async content(ownerId: string, assetId: string, subtitleId: string): Promise<string> {
    await this.rateLimiter.consumeShared('media-subtitle-read', ownerId, 600, 3_600_000);
    const [track] = await this.database.db.select({ content: mediaAssetSubtitles.content })
      .from(mediaAssetSubtitles)
      .innerJoin(mediaAssets, eq(mediaAssets.id, mediaAssetSubtitles.assetId))
      .innerJoin(users, and(eq(users.id, mediaAssets.ownerId), isNull(users.deletedAt)))
      .where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.ownerId, ownerId), eq(mediaAssetSubtitles.id, subtitleId)))
      .limit(1);
    if (!track) throw new NotFoundException('Subtitle track not found.');
    return track.content;
  }

  async create(ownerId: string, assetId: string, input: SharedSubtitleInput) {
    await this.rateLimiter.consumeShared('media-subtitle-create', ownerId, SUBTITLE_WRITES_PER_HOUR, 60 * 60 * 1_000);
    const sizeBytes = Buffer.byteLength(input.content, 'utf8');
    if (sizeBytes < 1 || sizeBytes > MAX_SHARED_SUBTITLE_BYTES) {
      throw new ConflictException('This subtitle exceeds the per-track size limit.');
    }

    return this.database.db.transaction(async (tx) => {
      const [owner] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, ownerId))
        .for('update')
        .limit(1);
      if (!owner || owner.deletedAt) throw new NotFoundException('Account not found.');

      const [asset] = await tx
        .select({ id: mediaAssets.id, fileName: mediaAssets.fileName, subtitleBytes: mediaAssets.subtitleBytes })
        .from(mediaAssets)
        .where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.ownerId, ownerId)))
        .for('update')
        .limit(1);
      if (!asset || !isSubtitleEligibleFile(asset.fileName)) {
        throw new NotFoundException('Media library item is not available for shared subtitles.');
      }
      if (asset.subtitleBytes + sizeBytes > MAX_MEDIA_ASSET_SUBTITLE_BYTES) {
        throw new ConflictException('This media item reached its shared subtitle storage limit.');
      }

      const [countResult] = await tx
        .select({ value: count() })
        .from(mediaAssetSubtitles)
        .where(eq(mediaAssetSubtitles.assetId, assetId));
      if ((countResult?.value ?? 0) >= MAX_SHARED_SUBTITLES_PER_ASSET) {
        throw new ConflictException('This media item already has the maximum number of shared subtitles.');
      }

      const [existingLanguage] = await tx
        .select({ id: mediaAssetSubtitles.id })
        .from(mediaAssetSubtitles)
        .where(and(
          eq(mediaAssetSubtitles.assetId, assetId),
          eq(mediaAssetSubtitles.language, input.language),
        ))
        .limit(1);
      if (existingLanguage) throw new ConflictException('A subtitle for this language already exists.');

      const usage = await readMediaStorageUsage(tx, ownerId);
      if (!Number.isSafeInteger(usage.usedBytes) || !Number.isSafeInteger(usage.reservedBytes) ||
        usage.usedBytes + usage.reservedBytes + sizeBytes > MAX_MEDIA_LIBRARY_BYTES) {
        throw new ConflictException('Your media storage limit would be exceeded.');
      }
      await reservePrivateMediaStorage(tx, { addedBytes: sizeBytes });

      const [created] = await tx
        .insert(mediaAssetSubtitles)
        .values({
          assetId,
          language: input.language,
          label: input.label,
          content: input.content,
          sizeBytes,
        })
        .returning({
          id: mediaAssetSubtitles.id,
          language: mediaAssetSubtitles.language,
          label: mediaAssetSubtitles.label,
          sizeBytes: mediaAssetSubtitles.sizeBytes,
          createdAt: mediaAssetSubtitles.createdAt,
        });
      if (!created) throw new InternalServerErrorException('Subtitle could not be saved.');

      await tx
        .update(mediaAssets)
        .set({ subtitleBytes: sql`${mediaAssets.subtitleBytes} + ${sizeBytes}` })
        .where(eq(mediaAssets.id, assetId));
      return { item: trackView(created) };
    });
  }

  async remove(ownerId: string, assetId: string, subtitleId: string): Promise<{ deleted: true }> {
    await this.rateLimiter.consumeShared('media-subtitle-delete', ownerId, SUBTITLE_WRITES_PER_HOUR, 60 * 60 * 1_000);
    return this.database.db.transaction(async (tx) => {
      const [owner] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, ownerId))
        .for('update')
        .limit(1);
      if (!owner || owner.deletedAt) throw new NotFoundException('Account not found.');

      const [asset] = await tx
        .select({ id: mediaAssets.id, subtitleBytes: mediaAssets.subtitleBytes })
        .from(mediaAssets)
        .where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.ownerId, ownerId)))
        .for('update')
        .limit(1);
      if (!asset) throw new NotFoundException('Media library item not found.');

      const [subtitle] = await tx
        .select({ id: mediaAssetSubtitles.id, sizeBytes: mediaAssetSubtitles.sizeBytes })
        .from(mediaAssetSubtitles)
        .where(and(eq(mediaAssetSubtitles.assetId, assetId), eq(mediaAssetSubtitles.id, subtitleId)))
        .limit(1);
      if (!subtitle) throw new NotFoundException('Shared subtitle not found.');
      if (asset.subtitleBytes < subtitle.sizeBytes) {
        throw new InternalServerErrorException('Media subtitle storage metadata is inconsistent.');
      }

      await tx.delete(mediaAssetSubtitles).where(eq(mediaAssetSubtitles.id, subtitleId));
      await tx
        .update(mediaAssets)
        .set({ subtitleBytes: sql`${mediaAssets.subtitleBytes} - ${subtitle.sizeBytes}` })
        .where(eq(mediaAssets.id, assetId));
      return { deleted: true };
    });
  }

  private async requireOwnedAsset(ownerId: string, assetId: string): Promise<void> {
    const [asset] = await this.database.db
      .select({ id: mediaAssets.id })
      .from(mediaAssets)
      .innerJoin(users, and(eq(users.id, mediaAssets.ownerId), isNull(users.deletedAt)))
      .where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.ownerId, ownerId)))
      .limit(1);
    if (!asset) throw new NotFoundException('Media library item not found.');
  }
}
