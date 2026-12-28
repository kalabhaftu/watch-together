import { Injectable, InternalServerErrorException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { MEDIA_DOWNLOAD_URL_TTL_SECONDS, type MediaDownloadResponse } from '../../../../packages/contracts/media-download.js';
import { isMediaOriginalStorageKey, isRemoteMediaOriginalStorageKey, mediaOriginalKey } from '../../../../packages/contracts/media-original-storage.js';
import { DatabaseService } from '../database/database.service.js';
import { mediaAssets, users } from '../database/schema.js';
import { S3ObjectStore } from '../object-storage/s3-object-store.js';

@Injectable()
export class MediaDownloadUrlService {
  private readonly store = S3ObjectStore.fromEnvironment();

  constructor(private readonly database: DatabaseService) {}

  async issue(userId: string, assetId: string): Promise<MediaDownloadResponse> {
    const [asset] = await this.database.db.select({
      fileName: mediaAssets.fileName,
      storageKey: mediaAssets.storageKey,
    }).from(mediaAssets)
      .innerJoin(users, eq(users.id, mediaAssets.ownerId))
      .where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.ownerId, userId),
        isNull(mediaAssets.deleteClaimedAt), isNull(users.deletedAt)))
      .limit(1);
    if (!asset) throw new NotFoundException('Media library item not found.');
    if (!isMediaOriginalStorageKey(asset.storageKey, userId, assetId)) {
      throw new InternalServerErrorException('Media library storage metadata is invalid.');
    }
    if (!isRemoteMediaOriginalStorageKey(asset.storageKey, userId, assetId)) return { kind: 'proxy' };
    if (!this.store) throw new ServiceUnavailableException('Media download storage is unavailable.');
    if (!this.store.supportsDirectDownload) return { kind: 'proxy' };
    const now = new Date(Math.floor(Date.now() / 1_000) * 1_000);
    try {
      const url = await this.store.signDownload(mediaOriginalKey(userId, assetId), asset.fileName,
        MEDIA_DOWNLOAD_URL_TTL_SECONDS, now);
      return { kind: 'signed', url, expiresAt: new Date(now.getTime() + MEDIA_DOWNLOAD_URL_TTL_SECONDS * 1_000).toISOString() };
    } catch {
      throw new ServiceUnavailableException('Media download is temporarily unavailable.');
    }
  }
}
