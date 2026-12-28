import { authorizedHlsFile } from './hls-file-policy.js';
import { storedAudioTracks } from './hls-stored-tracks.js';
import { ConflictException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import { MAX_MEDIA_LIBRARY_ITEMS, type MediaAsset } from '../../../../packages/contracts/media-library.js';
import { MAX_MEDIA_THUMBNAIL_BYTES, type MediaProcessingRendition, type MediaRenditionProfile } from '../../../../packages/contracts/media-processing.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { mediaAssetMetadata, mediaAssetRenditions, mediaAssets, mediaProcessingJobs, userNotifications, users } from '../database/schema.js';
import { LocalMediaStorageService } from './local-media-storage.service.js';
import { LocalMediaRenditionStorageService } from './media-rendition-storage.service.js';

const MEDIA_DELETES_PER_HOUR = 120;

function toAsset(row: {
  id: string;
  fileName: string;
  fileSizeBytes: number;
  subtitleBytes: number;
  thumbnailAvailable: boolean;
  sha256: string;
  createdAt: Date;
}): MediaAsset {
  return {
    id: row.id,
    fileName: row.fileName,
    fileSizeBytes: row.fileSizeBytes,
    subtitleBytes: row.subtitleBytes,
    thumbnailAvailable: row.thumbnailAvailable,
    sha256: row.sha256,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class MediaLibraryService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly storage: LocalMediaStorageService,
    private readonly renditionStorage: LocalMediaRenditionStorageService,
  ) {}

  async list(userId: string): Promise<{ items: MediaAsset[] }> {
    const rows = await this.database.db
      .select({
        id: mediaAssets.id,
        fileName: mediaAssets.fileName,
        fileSizeBytes: mediaAssets.fileSizeBytes,
        subtitleBytes: mediaAssets.subtitleBytes,
        thumbnailAvailable: sql<boolean>`coalesce(${mediaAssetMetadata.thumbnailBytes} > 0, false)`,
        sha256: mediaAssets.sha256,
        createdAt: mediaAssets.createdAt,
      })
      .from(mediaAssets)
      .leftJoin(mediaAssetMetadata, eq(mediaAssetMetadata.assetId, mediaAssets.id))
      .where(eq(mediaAssets.ownerId, userId))
      .orderBy(desc(mediaAssets.createdAt), desc(mediaAssets.id))
      .limit(MAX_MEDIA_LIBRARY_ITEMS);
    return { items: rows.map(toAsset) };
  }

  async downloadInfo(userId: string, assetId: string) {
    const [asset] = await this.database.db
      .select({
        id: mediaAssets.id,
        fileName: mediaAssets.fileName,
        fileSizeBytes: mediaAssets.fileSizeBytes,
        subtitleBytes: mediaAssets.subtitleBytes,
        thumbnailAvailable: sql<boolean>`coalesce(${mediaAssetMetadata.thumbnailBytes} > 0, false)`,
        sha256: mediaAssets.sha256,
        storageKey: mediaAssets.storageKey,
        createdAt: mediaAssets.createdAt,
      })
      .from(mediaAssets)
      .leftJoin(mediaAssetMetadata, eq(mediaAssetMetadata.assetId, mediaAssets.id))
      .where(and(eq(mediaAssets.ownerId, userId), eq(mediaAssets.id, assetId)))
      .limit(1);
    if (!asset) throw new NotFoundException('Media library item not found.');
    if (asset.storageKey !== this.storage.storageKey(userId, assetId)) {
      throw new InternalServerErrorException('Media library storage metadata is invalid.');
    }

    try {
      const sizeBytes = await this.storage.assetSize(userId, assetId);
      if (sizeBytes !== asset.fileSizeBytes) {
        throw new InternalServerErrorException('Stored media size does not match its record.');
      }
      return {
        item: toAsset(asset),
        sizeBytes,
      };
    } catch (error) {
      if (error instanceof InternalServerErrorException) throw error;
      throw new NotFoundException('Media file is not available.');
    }
  }

  async hlsRenditions(userId: string, assetId: string): Promise<MediaProcessingRendition[]> {
    const rows = await this.database.db
      .select({
        profile: mediaAssetRenditions.profile,
        width: mediaAssetRenditions.width,
        height: mediaAssetRenditions.height,
        videoCodec: mediaAssetRenditions.videoCodec,
        audioCodec: mediaAssetRenditions.audioCodec,
        videoBitrateBps: mediaAssetRenditions.videoBitrateBps,
        audioBitrateBps: mediaAssetRenditions.audioBitrateBps,
        segmentCount: mediaAssetRenditions.segmentCount,
        audioTracks: mediaAssetRenditions.audioTracks,
        totalBytes: mediaAssetRenditions.totalBytes,
        storageKey: mediaAssetRenditions.storageKey,
      })
      .from(mediaAssetRenditions)
      .innerJoin(mediaAssets, and(
        eq(mediaAssets.id, mediaAssetRenditions.assetId),
        eq(mediaAssets.ownerId, mediaAssetRenditions.ownerId),
      ))
      .innerJoin(mediaProcessingJobs, and(
        eq(mediaProcessingJobs.assetId, mediaAssetRenditions.assetId),
        eq(mediaProcessingJobs.ownerId, mediaAssetRenditions.ownerId),
        eq(mediaProcessingJobs.state, 'ready'),
      ))
      .where(and(
        eq(mediaAssetRenditions.ownerId, userId),
        eq(mediaAssetRenditions.assetId, assetId),
      ))
      .orderBy(desc(mediaAssetRenditions.height));
    if (rows.length === 0) throw new NotFoundException('HLS renditions are not available.');
    return rows.map((row) => {
      if (row.storageKey !== this.renditionStorage.renditionStorageKey(userId, assetId, row.profile)) {
        throw new InternalServerErrorException('Media rendition storage metadata is invalid.');
      }
      if (row.videoCodec !== 'h264' || (row.audioCodec !== null && row.audioCodec !== 'aac')) {
        throw new InternalServerErrorException('Media rendition codec metadata is invalid.');
      }
      return {
        profile: row.profile,
        width: row.width,
        height: row.height,
        videoCodec: row.videoCodec,
        audioCodec: row.audioCodec,
        videoBitrateBps: row.videoBitrateBps,
        audioBitrateBps: row.audioBitrateBps,
        segmentCount: row.segmentCount,
        totalBytes: row.totalBytes,
        ...storedAudioTracks(row.audioTracks, row.audioCodec),
      };
    });
  }

  async openHlsFile(userId: string, assetId: string, profile: MediaRenditionProfile, fileName: string) {
    const rendition = (await this.hlsRenditions(userId, assetId)).find((item) => item.profile === profile);
    if (!rendition) throw new NotFoundException('HLS rendition is not available.');
    if (!authorizedHlsFile(rendition, fileName)) throw new NotFoundException('HLS file is not available.');
    const file = await this.renditionStorage.openRenditionFile(userId, assetId, rendition.profile, fileName);
    if (file.sizeBytes < 1 || file.sizeBytes > rendition.totalBytes) {
      file.stream.destroy();
      throw new InternalServerErrorException('Media rendition file size is invalid.');
    }
    return file;
  }

  async readHlsVariantPlaylist(userId: string, assetId: string, profile: MediaRenditionProfile, fileName = 'index.m3u8'): Promise<string> {
    const rendition = (await this.hlsRenditions(userId, assetId)).find((item) => item.profile === profile);
    if (!rendition) throw new NotFoundException('HLS rendition is not available.');
    const file = authorizedHlsFile(rendition, fileName);
    if (!file || (file.kind !== 'video-playlist' && file.kind !== 'audio-playlist')) throw new NotFoundException('HLS playlist is not available.');
    const playlist = await this.renditionStorage.readRenditionPlaylist(userId, assetId, rendition.profile, fileName);
    if (Buffer.byteLength(playlist) > rendition.totalBytes) {
      throw new InternalServerErrorException('Media rendition playlist size is invalid.');
    }
    return playlist;
  }

  async openThumbnail(userId: string, assetId: string) {
    const [thumbnail] = await this.database.db
      .select({
        width: mediaAssetMetadata.thumbnailWidth,
        height: mediaAssetMetadata.thumbnailHeight,
        totalBytes: mediaAssetMetadata.thumbnailBytes,
      })
      .from(mediaAssets)
      .innerJoin(mediaProcessingJobs, and(
        eq(mediaProcessingJobs.assetId, mediaAssets.id),
        eq(mediaProcessingJobs.ownerId, mediaAssets.ownerId),
        eq(mediaProcessingJobs.state, 'ready'),
      ))
      .innerJoin(mediaAssetMetadata, eq(mediaAssetMetadata.assetId, mediaAssets.id))
      .where(and(eq(mediaAssets.ownerId, userId), eq(mediaAssets.id, assetId)))
      .limit(1);
    if (!thumbnail || thumbnail.totalBytes === 0) throw new NotFoundException('Media thumbnail is not available.');
    if (thumbnail.width < 2 || thumbnail.width > 640 || thumbnail.width % 2 !== 0 ||
      thumbnail.height < 2 || thumbnail.height > 640 || thumbnail.height % 2 !== 0 ||
      thumbnail.totalBytes < 1 || thumbnail.totalBytes > MAX_MEDIA_THUMBNAIL_BYTES) {
      throw new InternalServerErrorException('Media thumbnail metadata is invalid.');
    }
    let file: Awaited<ReturnType<LocalMediaRenditionStorageService['openThumbnailFile']>>;
    try {
      file = await this.renditionStorage.openThumbnailFile(userId, assetId);
    } catch {
      throw new NotFoundException('Media thumbnail is not available.');
    }
    if (file.sizeBytes !== thumbnail.totalBytes) {
      file.stream.destroy();
      throw new NotFoundException('Media thumbnail is not available.');
    }
    return file;
  }

  async openContent(userId: string, assetId: string, range?: { start: number; end: number }) {
    return this.storage.openAsset(userId, assetId, range);
  }

  async remove(userId: string, assetId: string): Promise<{ deleted: true }> {
    await this.rateLimiter.consumeShared('media-library-delete', userId, MEDIA_DELETES_PER_HOUR, 60 * 60 * 1_000);
    const [asset] = await this.database.db
      .select({ id: mediaAssets.id, storageKey: mediaAssets.storageKey })
      .from(mediaAssets)
      .where(and(eq(mediaAssets.ownerId, userId), eq(mediaAssets.id, assetId)))
      .limit(1);
    if (!asset) throw new NotFoundException('Media library item not found.');
    if (asset.storageKey !== this.storage.storageKey(userId, assetId)) {
      throw new InternalServerErrorException('Media library storage metadata is invalid.');
    }

    try {
      await this.storage.deleteAsset(userId, assetId);
    } catch {
      throw new ConflictException('Media file could not be removed. Retry the deletion.');
    }
    await this.database.db.transaction(async (tx) => {
      // Match the worker's owner lock so a concurrent completion cannot recreate the notification.
      await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update').limit(1);
      await tx.delete(userNotifications).where(and(
        eq(userNotifications.userId, userId),
        eq(userNotifications.kind, 'media_processing_complete'),
        eq(userNotifications.resourceId, assetId),
      ));
      await tx.delete(mediaAssets).where(and(eq(mediaAssets.ownerId, userId), eq(mediaAssets.id, assetId)));
    });
    return { deleted: true };
  }
}
