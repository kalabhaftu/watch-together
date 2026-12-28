import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { and, desc, eq, gt, inArray, isNotNull, isNull, lte, ne } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { mediaAssetMetadata, mediaAssets, mediaAssetRenditions, mediaProcessingJobs, mediaUploadSessions, users } from '../database/schema.js';
import { LocalMediaStorageService } from './local-media-storage.service.js';
import { LocalMediaRenditionStorageService } from './media-rendition-storage.service.js';

const STORAGE_RECONCILE_INTERVAL_MS = 5 * 60 * 1_000;
const STORAGE_RECONCILE_BATCH_SIZE = 200;
const PROCESSING_ARTIFACT_GRACE_MS = 6 * 60 * 60 * 1_000;

@Injectable()
export class MediaStorageReconcilerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(MediaStorageReconcilerService.name);
  private timer: ReturnType<typeof setInterval> | undefined;
  private running = false;

  constructor(
    private readonly database: DatabaseService,
    private readonly storage: LocalMediaStorageService,
    private readonly renditionStorage: LocalMediaRenditionStorageService,
  ) {}

  onApplicationBootstrap(): void {
    void this.reconcile();
    this.timer = setInterval(() => void this.reconcile(), STORAGE_RECONCILE_INTERVAL_MS);
    this.timer.unref?.();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async reconcile(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.removeExpiredUploads();
      await this.removeStaleProcessingInputs();
      await this.removeStaleProcessingRenditions();
      await this.removeFinalizedPromotionMarkers();
      const ownerIds = await this.storage.listOwnerDirectoryIds();
      for (let offset = 0; offset < ownerIds.length; offset += STORAGE_RECONCILE_BATCH_SIZE) {
        const batch = ownerIds.slice(offset, offset + STORAGE_RECONCILE_BATCH_SIZE);
        const tombstones = await this.database.db
          .select({ id: users.id })
          .from(users)
          .where(and(inArray(users.id, batch), isNotNull(users.deletedAt)));
        for (const tombstone of tombstones) await this.storage.deleteOwnerData(tombstone.id);
        const activeOwners = batch.filter((ownerId) => !tombstones.some((row) => row.id === ownerId));
        if (activeOwners.length > 0) {
          await this.removeOrphanUploadDirectories(activeOwners);
          await this.removeOrphanRenditionDirectories(activeOwners);
        }
      }
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
        ? error.code
        : 'unknown';
      this.logger.warn(`Private media cleanup could not finish (${code}).`);
    } finally {
      this.running = false;
    }
  }

  private async removeExpiredUploads(): Promise<void> {
    const now = new Date();
    const expired = await this.database.db
      .select({ id: mediaUploadSessions.id, ownerId: mediaUploadSessions.ownerId })
      .from(mediaUploadSessions)
      .where(and(
        lte(mediaUploadSessions.expiresAt, now),
        ne(mediaUploadSessions.completionState, 'processing'),
      ))
      .orderBy(desc(mediaUploadSessions.expiresAt))
      .limit(STORAGE_RECONCILE_BATCH_SIZE);
    for (const upload of expired) {
      await this.storage.deleteUploadFiles(upload.ownerId, upload.id, true);
      await this.database.db
        .delete(mediaUploadSessions)
        .where(and(
          eq(mediaUploadSessions.id, upload.id),
          eq(mediaUploadSessions.ownerId, upload.ownerId),
          lte(mediaUploadSessions.expiresAt, now),
          ne(mediaUploadSessions.completionState, 'processing'),
        ));
    }
  }

  private async removeOrphanUploadDirectories(ownerIds: readonly string[]): Promise<void> {
    for (const ownerId of ownerIds) {
      const directoryIds = await this.storage.listUploadDirectoryIds(ownerId);
      if (directoryIds.length === 0) continue;
      // Read sessions after enumerating directories. An upload can be created
      // while the filesystem is being scanned, and its ID is assigned by the API.
      const sessions = await this.database.db
        .select({ id: mediaUploadSessions.id })
        .from(mediaUploadSessions)
        .where(and(
          eq(mediaUploadSessions.ownerId, ownerId),
          inArray(mediaUploadSessions.id, directoryIds),
        ));
      const activeSessions = new Set(sessions.map((session) => session.id.toLowerCase()));
      for (const uploadId of directoryIds) {
        if (!activeSessions.has(uploadId)) await this.storage.deleteUploadFiles(ownerId, uploadId);
      }
    }
  }

  private async removeOrphanRenditionDirectories(ownerIds: readonly string[]): Promise<void> {
    // The snapshot only avoids unnecessary locks. Every deletion is checked
    // again under the owner lock after the directory has been enumerated.
    const [renditions, thumbnails, activeJobs] = await Promise.all([
      this.database.db.select({ ownerId: mediaAssetRenditions.ownerId, assetId: mediaAssetRenditions.assetId })
        .from(mediaAssetRenditions)
        .where(inArray(mediaAssetRenditions.ownerId, [...ownerIds])),
      this.database.db.select({ ownerId: mediaAssets.ownerId, assetId: mediaAssets.id })
        .from(mediaAssetMetadata)
        .innerJoin(mediaAssets, eq(mediaAssets.id, mediaAssetMetadata.assetId))
        .where(and(inArray(mediaAssets.ownerId, [...ownerIds]), gt(mediaAssetMetadata.thumbnailBytes, 0))),
      this.database.db.select({ ownerId: mediaProcessingJobs.ownerId, assetId: mediaProcessingJobs.assetId })
        .from(mediaProcessingJobs)
        .where(and(
          inArray(mediaProcessingJobs.ownerId, [...ownerIds]),
          inArray(mediaProcessingJobs.state, ['probing', 'cancel_requested']),
        )),
    ]);
    const keys = (rows: { ownerId: string; assetId: string }[]) =>
      new Set(rows.map(({ ownerId, assetId }) => `${ownerId}/${assetId.toLowerCase()}`));
    const renditionKeys = keys(renditions);
    const thumbnailKeys = keys(thumbnails);
    const activeKeys = keys(activeJobs);
    for (const ownerId of ownerIds) {
      for (const assetId of await this.renditionStorage.listRenditionAssetIds(ownerId)) {
        const key = `${ownerId}/${assetId}`;
        if (activeKeys.has(key) || (renditionKeys.has(key) && thumbnailKeys.has(key))) continue;
        await this.removeOrphanRendition(ownerId, assetId);
      }
    }
  }

  private async removeOrphanRendition(ownerId: string, assetId: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      // The worker takes this owner lock before claiming a processing job.
      // Hold it through cleanup so a new attempt cannot start during removal.
      await tx.select({ id: users.id }).from(users).where(eq(users.id, ownerId)).for('update').limit(1);
      const [asset] = await tx.select({ id: mediaAssets.id, deleteClaimedAt: mediaAssets.deleteClaimedAt })
        .from(mediaAssets)
        .where(and(eq(mediaAssets.ownerId, ownerId), eq(mediaAssets.id, assetId)))
        .limit(1);
      if (asset?.deleteClaimedAt) return;
      const [active] = await tx.select({ id: mediaProcessingJobs.id })
        .from(mediaProcessingJobs)
        .where(and(
          eq(mediaProcessingJobs.ownerId, ownerId),
          eq(mediaProcessingJobs.assetId, assetId),
          inArray(mediaProcessingJobs.state, ['probing', 'cancel_requested']),
        ))
        .limit(1);
      if (active) return;
      const [rendition] = await tx.select({ assetId: mediaAssetRenditions.assetId })
        .from(mediaAssetRenditions)
        .where(and(eq(mediaAssetRenditions.ownerId, ownerId), eq(mediaAssetRenditions.assetId, assetId)))
        .limit(1);
      const [thumbnail] = await tx.select({ bytes: mediaAssetMetadata.thumbnailBytes })
        .from(mediaAssetMetadata)
        .innerJoin(mediaAssets, eq(mediaAssets.id, mediaAssetMetadata.assetId))
        .where(and(eq(mediaAssets.ownerId, ownerId), eq(mediaAssets.id, assetId)))
        .limit(1);
      const hasThumbnail = (thumbnail?.bytes ?? 0) > 0;
      if (!asset || (!rendition && !hasThumbnail)) {
        await this.renditionStorage.deleteRenditionAsset(ownerId, assetId);
      } else if (!hasThumbnail) {
        await this.renditionStorage.deleteRenditionThumbnail(ownerId, assetId);
      }
    });
  }

  private async removeStaleProcessingInputs(): Promise<void> {
    const olderThan = new Date(Date.now() - PROCESSING_ARTIFACT_GRACE_MS);
    for (const attempt of await this.renditionStorage.listProcessingInputAttempts()) {
      if (attempt.modifiedAt >= olderThan) continue;
      const [jobId, attemptId] = attempt.path.split('.');
      if (!jobId || !attemptId) continue;
      const active = await this.database.db
        .select({ id: mediaProcessingJobs.id })
        .from(mediaProcessingJobs)
        .where(and(
          eq(mediaProcessingJobs.id, jobId),
          eq(mediaProcessingJobs.activeAttemptId, attemptId),
          inArray(mediaProcessingJobs.state, ['probing', 'cancel_requested']),
        ))
        .limit(1);
      if (active.length === 0) await this.renditionStorage.deleteProcessingInputAttempt(attempt.path, olderThan);
    }
  }

  private async removeStaleProcessingRenditions(): Promise<void> {
    const olderThan = new Date(Date.now() - PROCESSING_ARTIFACT_GRACE_MS);
    for (const attempt of await this.renditionStorage.listProcessingRenditionAttempts()) {
      if (attempt.modifiedAt >= olderThan) continue;
      const [jobId, attemptId] = attempt.path.split('.');
      if (!jobId || !attemptId) continue;
      // Recheck the exact attempt immediately before deletion. The six-hour grace window
      // keeps crash recovery and slow transcode/copy work intact.
      const active = await this.database.db
        .select({ id: mediaProcessingJobs.id })
        .from(mediaProcessingJobs)
        .where(and(
          eq(mediaProcessingJobs.id, jobId),
          eq(mediaProcessingJobs.activeAttemptId, attemptId),
          inArray(mediaProcessingJobs.state, ['probing', 'cancel_requested']),
        ))
        .limit(1);
      if (active.length === 0) await this.renditionStorage.deleteProcessingRenditionAttempt(attempt.path, olderThan);
    }
  }

  private async removeFinalizedPromotionMarkers(): Promise<void> {
    for (const marker of await this.renditionStorage.listRenditionPromotionMarkers()) {
      const [jobId, attemptId] = marker.value.split('.');
      if (!jobId || !attemptId) continue;
      const finalized = await this.database.db
        .select({ id: mediaProcessingJobs.id })
        .from(mediaProcessingJobs)
        .where(and(
          eq(mediaProcessingJobs.id, jobId),
          eq(mediaProcessingJobs.ownerId, marker.ownerId),
          eq(mediaProcessingJobs.assetId, marker.assetId),
          eq(mediaProcessingJobs.state, 'ready'),
          isNull(mediaProcessingJobs.activeAttemptId),
        ))
        .limit(1);
      if (finalized.length === 0) continue;

      // Recheck immediately before unlinking in case processing state changed after enumeration.
      const stillFinalized = await this.database.db
        .select({ id: mediaProcessingJobs.id })
        .from(mediaProcessingJobs)
        .where(and(
          eq(mediaProcessingJobs.id, jobId),
          eq(mediaProcessingJobs.ownerId, marker.ownerId),
          eq(mediaProcessingJobs.assetId, marker.assetId),
          eq(mediaProcessingJobs.state, 'ready'),
          isNull(mediaProcessingJobs.activeAttemptId),
        ))
        .limit(1);
      if (stillFinalized.length > 0) {
        await this.renditionStorage.deleteRenditionPromotionMarker(marker.ownerId, marker.assetId, marker.value);
      }
    }
  }
}
