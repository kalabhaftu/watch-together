import { ConflictException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { mediaAssetMetadata, mediaAssets, userNotifications, users } from '../database/schema.js';
import { LocalMediaStorageService } from './local-media-storage.service.js';
import { MediaDerivedObjectCleanup } from './media-derived-object-cleanup.js';
import { isMediaOriginalStorageKey, isRemoteMediaOriginalStorageKey } from '../../../../packages/contracts/media-original-storage.js';

const MEDIA_DELETES_PER_HOUR = 120;
export const MEDIA_DELETE_LEASE_MS = 5 * 60 * 1_000;

@Injectable()
export class MediaAssetDeletionService {
  private readonly derived = new MediaDerivedObjectCleanup();

  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly storage: LocalMediaStorageService,
  ) {}

  async remove(userId: string, assetId: string): Promise<{ deleted: true }> {
    await this.rateLimiter.consumeShared('media-library-delete', userId, MEDIA_DELETES_PER_HOUR, 60 * 60 * 1_000);
    const claimed = await this.claim(userId, assetId, false);
    if (!claimed) throw new NotFoundException('Media library item not found.');
    await this.finish(userId, assetId);
    return { deleted: true };
  }

  async removeScheduled(userId: string, assetId: string): Promise<void> {
    if (await this.claim(userId, assetId, true)) await this.finish(userId, assetId);
  }

  private async claim(userId: string, assetId: string, scheduled: boolean): Promise<boolean> {
    return this.database.db.transaction(async (tx) => {
      // Match the owner lock used by upload completion and notification creation.
      const [owner] = await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update').limit(1);
      if (!owner) return false;
      const [asset] = await tx.select({
        storageKey: mediaAssets.storageKey,
        deleteAt: mediaAssets.deleteAt,
        deleteRetryAt: mediaAssets.deleteRetryAt,
        deleteClaimedAt: mediaAssets.deleteClaimedAt,
      }).from(mediaAssets).where(and(eq(mediaAssets.ownerId, userId), eq(mediaAssets.id, assetId))).for('update').limit(1);
      if (!asset) return false;
      const now = new Date();
      if (asset.deleteClaimedAt && asset.deleteRetryAt && asset.deleteRetryAt > now) {
        if (scheduled) return false;
        throw new ConflictException('Media deletion is already in progress.');
      }
      if (scheduled && !asset.deleteClaimedAt && (!asset.deleteAt || asset.deleteAt > now)) return false;
      if (asset.deleteRetryAt && asset.deleteRetryAt > now) return false;
      if (!isMediaOriginalStorageKey(asset.storageKey, userId, assetId)) {
        throw new InternalServerErrorException('Media library storage metadata is invalid.');
      }
      if (isRemoteMediaOriginalStorageKey(asset.storageKey, userId, assetId) && !this.storage.remoteOriginalsEnabled) {
        throw new ConflictException('Media object storage must be available before deletion.');
      }
      const [metadata] = await tx.select({ attemptId: mediaAssetMetadata.renditionObjectAttemptId })
        .from(mediaAssetMetadata).where(eq(mediaAssetMetadata.assetId, assetId)).limit(1);
      if (metadata?.attemptId && !this.derived.enabled) {
        throw new ConflictException('Media object storage must be available before deletion.');
      }
      await tx.update(mediaAssets).set({
        deleteClaimedAt: asset.deleteClaimedAt ?? now,
        deleteRetryAt: new Date(now.getTime() + MEDIA_DELETE_LEASE_MS),
      }).where(and(eq(mediaAssets.ownerId, userId), eq(mediaAssets.id, assetId)));
      return true;
    });
  }

  private async finish(userId: string, assetId: string): Promise<void> {
    try {
      // Paths are immutable and removal is idempotent, including after a process crash.
      await this.storage.deleteAsset(userId, assetId);
    } catch {
      throw new ConflictException('Media file could not be removed. Deletion will be retried.');
    }
    await this.database.db.transaction(async (tx) => {
      await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update').limit(1);
      await tx.delete(userNotifications).where(and(
        eq(userNotifications.userId, userId),
        eq(userNotifications.kind, 'media_processing_complete'),
        eq(userNotifications.resourceId, assetId),
      ));
      await tx.delete(mediaAssets).where(and(eq(mediaAssets.ownerId, userId), eq(mediaAssets.id, assetId)));
    });
  }
}
