import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { and, asc, eq, gt, inArray, isNotNull, isNull, like, lte, ne, sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { mediaAssetMetadata, mediaAssets, mediaAssetRenditions, mediaProcessingJobs, mediaUploadSessions, users } from '../database/schema.js';
import { LocalMediaStorageService } from './local-media-storage.service.js';
import { LocalMediaRenditionStorageService } from './media-rendition-storage.service.js';
import { removeExpiredMediaUpload } from './media-expired-upload-cleanup.js';
import { MediaDerivedObjectCleanup, type DerivedAttempt } from './media-derived-object-cleanup.js';

const STORAGE_RECONCILE_INTERVAL_MS = 5 * 60 * 1_000;
const STORAGE_RECONCILE_BATCH_SIZE = 200;
const PROCESSING_ARTIFACT_GRACE_MS = 6 * 60 * 60 * 1_000;
const DERIVED_SCAN_INTERVAL_MS = 60 * 60 * 1_000;
const DERIVED_CLEANUP_BATCH_SIZE = 20;

@Injectable()
export class MediaStorageReconcilerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(MediaStorageReconcilerService.name);
  private timer: ReturnType<typeof setInterval> | undefined;
  private running = false;
  private lastDerivedScan = 0;
  private readonly derived = new MediaDerivedObjectCleanup();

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
        for (const tombstone of tombstones) {
          if (!this.derived.enabled && await this.ownerHasRemoteMedia(tombstone.id)) {
            this.logger.warn('Remote media cleanup is waiting for object storage to be enabled.');
            continue;
          }
          await this.storage.deleteOwnerData(tombstone.id);
        }
        const activeOwners = batch.filter((ownerId) => !tombstones.some((row) => row.id === ownerId));
        if (activeOwners.length > 0) {
          await this.removeOrphanUploadDirectories(activeOwners);
          await this.removeOrphanRenditionDirectories(activeOwners);
        }
      }
      if (this.derived.enabled && Date.now() - this.lastDerivedScan >= DERIVED_SCAN_INTERVAL_MS) {
        await this.removeOrphanDerivedObjects();
        this.lastDerivedScan = Date.now();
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

  private async ownerHasRemoteMedia(ownerId: string): Promise<boolean> {
    const [original] = await this.database.db.select({ id: mediaAssets.id }).from(mediaAssets)
      .where(and(eq(mediaAssets.ownerId, ownerId), like(mediaAssets.storageKey, 's3:%'))).limit(1);
    if (original) return true;
    const [derived] = await this.database.db.select({ id: mediaAssetMetadata.assetId }).from(mediaAssetMetadata)
      .innerJoin(mediaAssets, eq(mediaAssets.id, mediaAssetMetadata.assetId))
      .where(and(eq(mediaAssets.ownerId, ownerId), isNotNull(mediaAssetMetadata.renditionObjectAttemptId))).limit(1);
    return !!derived;
  }

  private async removeOrphanDerivedObjects(): Promise<void> {
    const cutoff = Date.now() - PROCESSING_ARTIFACT_GRACE_MS;
    const candidates = (await this.derived.listAttempts()).filter((attempt) => attempt.modifiedAt.getTime() < cutoff);
    let removed = 0;
    for (let offset = 0; offset < candidates.length && removed < DERIVED_CLEANUP_BATCH_SIZE; offset += STORAGE_RECONCILE_BATCH_SIZE) {
      const batch = candidates.slice(offset, offset + STORAGE_RECONCILE_BATCH_SIZE);
      const live = await this.database.db.select({
        ownerId: mediaAssets.ownerId, assetId: mediaAssets.id, attemptId: mediaAssetMetadata.renditionObjectAttemptId,
      }).from(mediaAssetMetadata)
        .innerJoin(mediaAssets, eq(mediaAssets.id, mediaAssetMetadata.assetId))
        .innerJoin(users, eq(users.id, mediaAssets.ownerId))
        .where(and(inArray(mediaAssets.id, batch.map((attempt) => attempt.assetId)), isNull(users.deletedAt)));
      const committed = new Set(live.map((item) => `${item.ownerId}/${item.assetId}/${item.attemptId}`));
      for (const attempt of batch) {
        if (removed >= DERIVED_CLEANUP_BATCH_SIZE) break;
        if (committed.has(`${attempt.ownerId}/${attempt.assetId}/${attempt.attemptId}`)) continue;
        if (await this.removeOrphanDerivedAttempt(attempt)) removed++;
      }
    }
  }

  private async removeOrphanDerivedAttempt(attempt: DerivedAttempt): Promise<boolean> {
    return this.database.db.transaction(async (tx) => {
      // Finalization and deletion take this lock before changing ownership.
      const [owner] = await tx.select({ deletedAt: users.deletedAt }).from(users)
        .where(eq(users.id, attempt.ownerId)).for('update').limit(1);
      const [committed] = await tx.select({ attemptId: mediaAssetMetadata.renditionObjectAttemptId })
        .from(mediaAssetMetadata).innerJoin(mediaAssets, eq(mediaAssets.id, mediaAssetMetadata.assetId))
        .where(and(eq(mediaAssets.ownerId, attempt.ownerId), eq(mediaAssets.id, attempt.assetId)))
        .limit(1);
      if (owner && !owner.deletedAt && committed?.attemptId === attempt.attemptId) return false;
      const [active] = await tx.select({ id: mediaProcessingJobs.id }).from(mediaProcessingJobs)
        .where(and(
          eq(mediaProcessingJobs.ownerId, attempt.ownerId), eq(mediaProcessingJobs.assetId, attempt.assetId),
          eq(mediaProcessingJobs.activeAttemptId, attempt.attemptId),
          inArray(mediaProcessingJobs.state, ['probing', 'cancel_requested']),
        )).limit(1);
      if (active) return false;
      await this.derived.removeAttempt(attempt);
      return true;
    });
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
      .orderBy(asc(mediaUploadSessions.expiresAt))
      .limit(STORAGE_RECONCILE_BATCH_SIZE);
    for (const upload of expired) {
      await removeExpiredMediaUpload(this.database, this.storage, upload.ownerId, upload.id, now);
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
      await this.database.db.transaction(async (tx) => {
        // Match the worker's promotion lock. A nonblocking claim avoids holding up finalizers.
        const lock = `watch:media-rendition:${marker.ownerId}:${marker.assetId}`;
        const result = await tx.execute<{ acquired: boolean }>(sql`select pg_try_advisory_xact_lock(hashtextextended(${lock}::text, 0)) as acquired`);
        if (!result.rows[0]?.acquired) return;
        const [finalized] = await tx.select({ id: mediaProcessingJobs.id }).from(mediaProcessingJobs)
          .where(and(
            eq(mediaProcessingJobs.id, jobId), eq(mediaProcessingJobs.ownerId, marker.ownerId),
            eq(mediaProcessingJobs.assetId, marker.assetId), eq(mediaProcessingJobs.state, 'ready'),
            isNull(mediaProcessingJobs.activeAttemptId),
          )).limit(1);
        if (!finalized) return;
        const [metadata] = await tx.select({ attemptId: mediaAssetMetadata.renditionObjectAttemptId })
          .from(mediaAssetMetadata).where(eq(mediaAssetMetadata.assetId, marker.assetId)).limit(1);
        // Remote files are durable only while the committed attempt's driver is configured.
        if (metadata?.attemptId && !this.derived.enabled) return;
        const discardFiles = metadata?.attemptId === attemptId && this.derived.enabled;
        await this.renditionStorage.deleteRenditionPromotionMarker(marker.ownerId, marker.assetId, marker.value, discardFiles);
      });
    }
  }
}
