import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { and, asc, eq, sql } from 'drizzle-orm';
import {
  mediaUploadClientIdFromFingerprint,
  mediaUploadFingerprintInput,
  type MediaAsset,
} from '../../../../packages/contracts/media-library.js';
import { DatabaseService } from '../database/database.service.js';
import { lockPrivateMediaStorage } from '../media-storage/media-storage-quota.js';
import { mediaAssets, mediaProcessingJobs, mediaUploadParts, mediaUploadSessions, users } from '../database/schema.js';
import { LocalMediaStorageService, MediaStoragePartError, type MediaPartFile } from './local-media-storage.service.js';
import { mediaFileNameMatchesContainer } from './media-container-validation.js';
import { MediaUploadLockService } from './media-upload-lock.service.js';
import { MediaUploadSessionsService } from './media-upload-sessions.service.js';
import { mediaAssetView, type MediaUploadRow } from './media-upload.types.js';

const COMPLETION_RECOVERY_INTERVAL_MS = 10_000;
const COMPLETION_RECOVERY_BATCH_SIZE = 20;

@Injectable()
export class MediaUploadCompletionWorkerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(MediaUploadCompletionWorkerService.name);
  private readonly queued = new Set<string>();
  private readonly pending: Array<{ userId: string; uploadId: string }> = [];
  private workerRunning = false;
  private recoveryTimer: ReturnType<typeof setInterval> | undefined;

  constructor(
    private readonly database: DatabaseService,
    private readonly storage: LocalMediaStorageService,
    private readonly locks: MediaUploadLockService,
    private readonly sessions: MediaUploadSessionsService,
  ) {}

  onApplicationBootstrap(): void {
    void this.resumeProcessingSessions();
    this.recoveryTimer = setInterval(() => void this.resumeProcessingSessions(), COMPLETION_RECOVERY_INTERVAL_MS);
    this.recoveryTimer.unref?.();
  }

  onApplicationShutdown(): void {
    if (this.recoveryTimer) clearInterval(this.recoveryTimer);
  }

  async markForCompletion(userId: string, upload: MediaUploadRow): Promise<MediaUploadRow> {
    const parts = await this.readParts(upload.id);
    if (!this.hasAllParts(upload, parts)) {
      const updated = await this.updateCompletionState(userId, upload.id, 'uploading', 'part_missing');
      return updated ?? upload;
    }
    this.assertFingerprint(userId, upload, parts);

    const [processing] = await this.database.db
      .update(mediaUploadSessions)
      .set({ completionState: 'processing', completionError: null })
      .where(and(
        eq(mediaUploadSessions.id, upload.id),
        eq(mediaUploadSessions.ownerId, userId),
        eq(mediaUploadSessions.completionState, upload.completionState),
      ))
      .returning({
        id: mediaUploadSessions.id,
        clientUploadId: mediaUploadSessions.clientUploadId,
        ownerId: mediaUploadSessions.ownerId,
        fileName: mediaUploadSessions.fileName,
        fileSizeBytes: mediaUploadSessions.fileSizeBytes,
        partSizeBytes: mediaUploadSessions.partSizeBytes,
        partCount: mediaUploadSessions.partCount,
        completionState: mediaUploadSessions.completionState,
        completionError: mediaUploadSessions.completionError,
        expiresAt: mediaUploadSessions.expiresAt,
      });
    const active = processing ?? await this.sessions.findUpload(userId, upload.id, true);
    this.enqueueProcessing(userId, upload.id);
    return active;
  }

  private async resumeProcessingSessions(): Promise<void> {
    try {
      const rows = await this.database.db
        .select({ id: mediaUploadSessions.id, ownerId: mediaUploadSessions.ownerId })
        .from(mediaUploadSessions)
        .where(eq(mediaUploadSessions.completionState, 'processing'))
        .orderBy(asc(mediaUploadSessions.createdAt), asc(mediaUploadSessions.id))
        .limit(COMPLETION_RECOVERY_BATCH_SIZE);
      for (const row of rows) this.enqueueProcessing(row.ownerId, row.id);
    } catch (error) {
      this.logger.warn(`Pending media upload completion recovery could not run (${errorCode(error)}).`);
    }
  }

  private enqueueProcessing(userId: string, uploadId: string): void {
    const key = uploadId.toLowerCase();
    if (this.queued.has(key)) return;
    this.queued.add(key);
    this.pending.push({ userId, uploadId: key });
    void this.runPendingCompletions();
  }

  private async runPendingCompletions(): Promise<void> {
    if (this.workerRunning) return;
    this.workerRunning = true;
    try {
      while (this.pending.length > 0) {
        const job = this.pending.shift();
        if (!job) continue;
        try {
          await this.locks.run(job.uploadId, () => this.finishUploadExclusively(job.userId, job.uploadId));
        } catch (error) {
          this.logger.warn(`Media upload completion failed (${errorCode(error)}).`);
        } finally {
          this.queued.delete(job.uploadId);
        }
      }
    } finally {
      this.workerRunning = false;
      // An enqueue may occur after the loop's final check but before this worker
      // releases its slot. Start another drain without allowing overlapping jobs.
      if (this.pending.length > 0) void this.runPendingCompletions();
    }
  }

  private async finishUploadExclusively(userId: string, uploadId: string): Promise<void> {
    // The local lock coordinates requests in this process. The transaction-scoped
    // advisory lock prevents other API replicas from assembling the same upload.
    await this.database.db.transaction(async (tx) => {
      const result = await tx.execute(sql<{ locked: boolean }>`
        select pg_try_advisory_xact_lock(hashtextextended(${`watch:upload-completion:${uploadId.toLowerCase()}`}, 0)) as locked
      `);
      if (result.rows[0]?.locked !== true) return;
      try {
        await this.finishUpload(userId, uploadId);
      } catch (error) {
        this.logger.warn(`Media upload completion failed (${errorCode(error)}).`);
        await this.recoverFailedCompletion(userId, uploadId);
      }
    });
  }

  private async finishUpload(userId: string, uploadId: string): Promise<void> {
    const upload = await this.sessions.findUpload(userId, uploadId, true);
    if (upload.completionState !== 'processing') return;
    const parts = await this.readParts(uploadId);
    if (!this.hasAllParts(upload, parts)) {
      await this.updateCompletionState(userId, uploadId, 'uploading', 'part_missing');
      return;
    }

    try {
      this.assertFingerprint(userId, upload, parts);
    } catch {
      this.logger.warn('Stored upload fingerprints did not match the requested upload identity.');
      await this.updateCompletionState(userId, uploadId, 'failed', 'storage_error');
      return;
    }

    const mediaParts: MediaPartFile[] = parts.map((part) => ({
      partNumber: part.partNumber,
      sizeBytes: part.sizeBytes,
      sha256: part.sha256,
    }));
    let assembled: Awaited<ReturnType<LocalMediaStorageService['assembleUpload']>>;
    try {
      assembled = await this.storage.assembleUpload(userId, uploadId, uploadId, upload.fileSizeBytes, mediaParts);
    } catch (error) {
      if (error instanceof MediaStoragePartError) {
        await this.database.db
          .delete(mediaUploadParts)
          .where(and(
            eq(mediaUploadParts.uploadSessionId, uploadId),
            eq(mediaUploadParts.partNumber, error.partNumber),
          ));
        await this.storage.deletePart(userId, uploadId, error.partNumber).catch(() => undefined);
        await this.updateCompletionState(userId, uploadId, 'uploading', 'part_missing');
        return;
      }
      if (error instanceof Error && error.message === 'MEDIA_UPLOAD_SIZE_MISMATCH') {
        await this.updateCompletionState(userId, uploadId, 'uploading', 'part_missing');
        return;
      }
      throw error;
    }

    let header: Buffer;
    try {
      header = await this.storage.readAssetHeader(userId, uploadId);
    } catch {
      await this.storage.deleteAsset(userId, uploadId).catch(() => undefined);
      await this.updateCompletionState(userId, uploadId, 'uploading', 'storage_error');
      return;
    }
    if (!mediaFileNameMatchesContainer(upload.fileName, header)) {
      await this.storage.deleteAsset(userId, uploadId).catch(() => undefined);
      await this.updateCompletionState(userId, uploadId, 'failed', 'invalid_container');
      return;
    }

    const item = await this.persistCompletedAsset(userId, upload, assembled);
    if (!item) {
      await this.storage.deleteAsset(userId, uploadId).catch(() => undefined);
      return;
    }
    // If cleanup fails or the process stops here, the reconciler removes the now-orphaned
    // upload directory after checking that no session row still owns it.
    await this.storage.deleteUploadFiles(userId, uploadId).catch((error: unknown) => {
      this.logger.warn(`Completed upload parts await cleanup (${errorCode(error)}).`);
    });
  }

  private async persistCompletedAsset(
    userId: string,
    upload: MediaUploadRow,
    assembled: Awaited<ReturnType<LocalMediaStorageService['assembleUpload']>>,
  ): Promise<MediaAsset | null> {
    return this.database.db.transaction(async (tx) => {
      const [user] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!user || user.deletedAt) throw new NotFoundException('Account not found.');

      // Keep the existing upload reservation visible as the completed asset is persisted.
      await lockPrivateMediaStorage(tx);

      const [current] = await tx
        .select({
          id: mediaUploadSessions.id,
          clientUploadId: mediaUploadSessions.clientUploadId,
          fileName: mediaUploadSessions.fileName,
          fileSizeBytes: mediaUploadSessions.fileSizeBytes,
          completionState: mediaUploadSessions.completionState,
          expiresAt: mediaUploadSessions.expiresAt,
        })
        .from(mediaUploadSessions)
        .where(and(eq(mediaUploadSessions.id, upload.id), eq(mediaUploadSessions.ownerId, userId)))
        .for('update')
        .limit(1);
      if (!current) {
        const [alreadyComplete] = await tx
          .select({
            id: mediaAssets.id,
            fileName: mediaAssets.fileName,
            fileSizeBytes: mediaAssets.fileSizeBytes,
            subtitleBytes: mediaAssets.subtitleBytes,
            sha256: mediaAssets.sha256,
            createdAt: mediaAssets.createdAt,
            deleteAt: mediaAssets.deleteAt,
          })
          .from(mediaAssets)
          .where(and(eq(mediaAssets.ownerId, userId), eq(mediaAssets.id, upload.id)))
          .limit(1);
        if (!alreadyComplete) return null;
        await tx.insert(mediaProcessingJobs).values({
          ownerId: userId,
          assetId: alreadyComplete.id,
        }).onConflictDoNothing({ target: mediaProcessingJobs.assetId });
        return mediaAssetView(alreadyComplete);
      }
      if (current.completionState !== 'processing' ||
        current.fileName !== upload.fileName || current.fileSizeBytes !== upload.fileSizeBytes) return null;

      const [asset] = await tx
        .insert(mediaAssets)
        .values({
          id: upload.id,
          ownerId: userId,
          clientUploadId: current.clientUploadId,
          fileName: current.fileName,
          fileSizeBytes: assembled.sizeBytes,
          sha256: assembled.sha256,
          storageKey: assembled.storageKey,
        })
        .returning({
          id: mediaAssets.id,
          fileName: mediaAssets.fileName,
          fileSizeBytes: mediaAssets.fileSizeBytes,
          subtitleBytes: mediaAssets.subtitleBytes,
          sha256: mediaAssets.sha256,
          createdAt: mediaAssets.createdAt,
          deleteAt: mediaAssets.deleteAt,
        });
      if (!asset) throw new Error('MEDIA_ASSET_INSERT_FAILED');
      await tx.insert(mediaProcessingJobs).values({
        ownerId: userId,
        assetId: asset.id,
      }).onConflictDoNothing({ target: mediaProcessingJobs.assetId });
      await tx.delete(mediaUploadSessions).where(eq(mediaUploadSessions.id, upload.id));
      return mediaAssetView(asset);
    });
  }

  private async readParts(uploadId: string) {
    return this.database.db
      .select({
        partNumber: mediaUploadParts.partNumber,
        sizeBytes: mediaUploadParts.sizeBytes,
        sha256: mediaUploadParts.sha256,
      })
      .from(mediaUploadParts)
      .where(eq(mediaUploadParts.uploadSessionId, uploadId))
      .orderBy(asc(mediaUploadParts.partNumber));
  }

  private hasAllParts(upload: MediaUploadRow, parts: readonly { partNumber: number }[]): boolean {
    return parts.length === upload.partCount && parts.every((part, index) => part.partNumber === index);
  }

  private assertFingerprint(
    userId: string,
    upload: MediaUploadRow,
    parts: readonly { partNumber: number; sizeBytes: number; sha256: string }[],
  ): void {
    if (upload.clientUploadId[14]?.toLowerCase() !== '8') return;
    const fingerprintInput = mediaUploadFingerprintInput(userId, upload.fileName, upload.fileSizeBytes, parts);
    if (!fingerprintInput) throw new ConflictException('Stored upload part fingerprints are invalid.');
    const fingerprintSha256 = createHash('sha256').update(fingerprintInput, 'utf8').digest('hex');
    if (mediaUploadClientIdFromFingerprint(fingerprintSha256) !== upload.clientUploadId.toLowerCase()) {
      throw new ConflictException('Upload ID does not match its stored content fingerprint.');
    }
  }

  private async updateCompletionState(
    userId: string,
    uploadId: string,
    completionState: 'uploading' | 'processing' | 'failed',
    completionError: 'part_missing' | 'invalid_container' | 'storage_error' | null,
  ): Promise<MediaUploadRow | null> {
    const [row] = await this.database.db
      .update(mediaUploadSessions)
      .set({ completionState, completionError })
      .where(and(
        eq(mediaUploadSessions.id, uploadId),
        eq(mediaUploadSessions.ownerId, userId),
      ))
      .returning({
        id: mediaUploadSessions.id,
        clientUploadId: mediaUploadSessions.clientUploadId,
        ownerId: mediaUploadSessions.ownerId,
        fileName: mediaUploadSessions.fileName,
        fileSizeBytes: mediaUploadSessions.fileSizeBytes,
        partSizeBytes: mediaUploadSessions.partSizeBytes,
        partCount: mediaUploadSessions.partCount,
        completionState: mediaUploadSessions.completionState,
        completionError: mediaUploadSessions.completionError,
        expiresAt: mediaUploadSessions.expiresAt,
      });
    return row ?? null;
  }

  private async markStorageFailure(userId: string, uploadId: string): Promise<void> {
    try {
      await this.updateCompletionState(userId, uploadId, 'uploading', 'storage_error');
    } catch (error) {
      this.logger.warn(`Media upload completion state could not be recovered (${errorCode(error)}).`);
    }
  }

  private async recoverFailedCompletion(userId: string, uploadId: string): Promise<void> {
    try {
      if (!(await this.sessions.findAsset(userId, uploadId))) {
        await this.storage.deleteAsset(userId, uploadId).catch(() => undefined);
      }
      await this.markStorageFailure(userId, uploadId);
    } catch (error) {
      this.logger.warn(`Media upload completion recovery could not finish (${errorCode(error)}).`);
    }
  }
}

function errorCode(error: unknown): string {
  return typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
    ? error.code
    : 'unknown';
}
