import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { and, asc, eq } from 'drizzle-orm';
import {
  mediaUploadClientIdFromFingerprint,
  mediaUploadFingerprintInput,
  type MediaAsset,
} from '../../../../packages/contracts/media-library.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { mediaAssets, mediaUploadParts, mediaUploadSessions, users } from '../database/schema.js';
import { LocalMediaStorageService, MediaStoragePartError, type MediaPartFile } from './local-media-storage.service.js';
import { mediaFileNameMatchesContainer } from './media-container-validation.js';
import { MediaUploadLockService } from './media-upload-lock.service.js';
import { MediaUploadSessionsService } from './media-upload-sessions.service.js';
import { mediaAssetView } from './media-upload.types.js';

const UPLOAD_ACTIONS_PER_HOUR = 120;

@Injectable()
export class MediaUploadCompletionService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly storage: LocalMediaStorageService,
    private readonly locks: MediaUploadLockService,
    private readonly sessions: MediaUploadSessionsService,
  ) {}

  async completeUpload(userId: string, uploadId: string): Promise<{ item: MediaAsset }> {
    return this.locks.run(uploadId, () => this.completeUploadLocked(userId, uploadId));
  }

  private async completeUploadLocked(userId: string, uploadId: string): Promise<{ item: MediaAsset }> {
    this.rateLimiter.consume('media-upload-complete', userId, UPLOAD_ACTIONS_PER_HOUR, 60 * 60 * 1_000);
    const [alreadyComplete] = await this.database.db
      .select({
        id: mediaAssets.id,
        fileName: mediaAssets.fileName,
        fileSizeBytes: mediaAssets.fileSizeBytes,
        subtitleBytes: mediaAssets.subtitleBytes,
        sha256: mediaAssets.sha256,
        createdAt: mediaAssets.createdAt,
      })
      .from(mediaAssets)
      .where(and(eq(mediaAssets.ownerId, userId), eq(mediaAssets.id, uploadId)))
      .limit(1);
    if (alreadyComplete) return { item: mediaAssetView(alreadyComplete) };

    const upload = await this.sessions.findUpload(userId, uploadId);
    const parts = await this.database.db
      .select({
        partNumber: mediaUploadParts.partNumber,
        sizeBytes: mediaUploadParts.sizeBytes,
        sha256: mediaUploadParts.sha256,
      })
      .from(mediaUploadParts)
      .where(eq(mediaUploadParts.uploadSessionId, uploadId))
      .orderBy(asc(mediaUploadParts.partNumber));

    if (parts.length !== upload.partCount || parts.some((part, index) => part.partNumber !== index)) {
      throw new ConflictException('Upload is incomplete. Retry the missing parts before completing it.');
    }

    if (upload.clientUploadId[14]?.toLowerCase() === '8') {
      const fingerprintInput = mediaUploadFingerprintInput(
        userId,
        upload.fileName,
        upload.fileSizeBytes,
        parts,
      );
      if (!fingerprintInput) {
        throw new ConflictException('Stored upload part fingerprints are invalid.');
      }
      const fingerprintSha256 = createHash('sha256').update(fingerprintInput, 'utf8').digest('hex');
      if (mediaUploadClientIdFromFingerprint(fingerprintSha256) !== upload.clientUploadId.toLowerCase()) {
        throw new ConflictException('Upload ID does not match its stored content fingerprint.');
      }
    }

    const mediaParts: MediaPartFile[] = parts.map((part) => ({
      partNumber: part.partNumber,
      sizeBytes: part.sizeBytes,
      sha256: part.sha256,
    }));
    let assembled;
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
        throw new ConflictException(`Upload part ${error.partNumber} is missing or corrupt. Retry it before completing.`);
      }
      const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
      if (error instanceof Error && error.message === 'MEDIA_UPLOAD_SIZE_MISMATCH' || code === 'ENOENT') {
        throw new ConflictException('Upload data did not match its recorded size. Retry affected parts.');
      }
      throw new InternalServerErrorException('Uploaded file could not be assembled.');
    }

    let header: Buffer;
    try {
      header = await this.storage.readAssetHeader(userId, uploadId);
    } catch {
      await this.storage.deleteAsset(userId, uploadId).catch(() => undefined);
      throw new InternalServerErrorException('Uploaded file could not be inspected.');
    }
    if (!mediaFileNameMatchesContainer(upload.fileName, header)) {
      await this.storage.deleteAsset(userId, uploadId).catch(() => undefined);
      throw new BadRequestException('File contents do not match a supported video container. The upload can be canceled.');
    }

    // Drop multipart and assembly files before deleting the session row so a crash
    // after commit cannot strand large duplicate source bytes outside reconciliation.
    await this.storage.deleteUploadFiles(userId, uploadId);

    try {
      const item = await this.database.db.transaction(async (tx) => {
        const [user] = await tx
          .select({ id: users.id, deletedAt: users.deletedAt })
          .from(users)
          .where(eq(users.id, userId))
          .for('update')
          .limit(1);
        if (!user || user.deletedAt) throw new NotFoundException('Account not found.');

        const [current] = await tx
          .select({
            id: mediaUploadSessions.id,
            clientUploadId: mediaUploadSessions.clientUploadId,
            fileName: mediaUploadSessions.fileName,
            fileSizeBytes: mediaUploadSessions.fileSizeBytes,
            expiresAt: mediaUploadSessions.expiresAt,
          })
          .from(mediaUploadSessions)
          .where(and(eq(mediaUploadSessions.id, uploadId), eq(mediaUploadSessions.ownerId, userId)))
          .for('update')
          .limit(1);
        if (!current || current.expiresAt <= new Date()) {
          const [finished] = await tx
            .select({
              id: mediaAssets.id,
              fileName: mediaAssets.fileName,
              fileSizeBytes: mediaAssets.fileSizeBytes,
              subtitleBytes: mediaAssets.subtitleBytes,
              sha256: mediaAssets.sha256,
              createdAt: mediaAssets.createdAt,
            })
            .from(mediaAssets)
            .where(and(eq(mediaAssets.ownerId, userId), eq(mediaAssets.id, uploadId)))
            .limit(1);
          if (finished) return mediaAssetView(finished);
          throw new NotFoundException('Upload session not found.');
        }
        if (current.fileName !== upload.fileName || current.fileSizeBytes !== upload.fileSizeBytes) {
          throw new ConflictException('Upload session changed while completing.');
        }

        const [asset] = await tx
          .insert(mediaAssets)
          .values({
            id: uploadId,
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
          });
        if (!asset) throw new InternalServerErrorException('Media library item could not be saved.');
        await tx.delete(mediaUploadSessions).where(eq(mediaUploadSessions.id, uploadId));
        return mediaAssetView(asset);
      });
      await this.storage.deleteUploadFiles(userId, uploadId).catch(() => undefined);
      return { item };
    } catch (error) {
      if (error instanceof NotFoundException) await this.storage.deleteAsset(userId, uploadId).catch(() => undefined);
      throw error;
    }
  }

  async cancelUpload(userId: string, uploadId: string): Promise<{ cancelled: true }> {
    return this.locks.run(uploadId, () => this.cancelUploadLocked(userId, uploadId));
  }

  private async cancelUploadLocked(userId: string, uploadId: string): Promise<{ cancelled: true }> {
    this.rateLimiter.consume('media-upload-cancel', userId, UPLOAD_ACTIONS_PER_HOUR, 60 * 60 * 1_000);
    await this.database.db.transaction(async (tx) => {
      const [user] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!user || user.deletedAt) throw new NotFoundException('Account not found.');

      const [asset] = await tx
        .select({ id: mediaAssets.id })
        .from(mediaAssets)
        .where(and(eq(mediaAssets.ownerId, userId), eq(mediaAssets.id, uploadId)))
        .limit(1);
      if (asset) throw new ConflictException('This upload is already complete.');

      const [session] = await tx
        .select({ id: mediaUploadSessions.id })
        .from(mediaUploadSessions)
        .where(and(eq(mediaUploadSessions.id, uploadId), eq(mediaUploadSessions.ownerId, userId)))
        .for('update')
        .limit(1);
      if (!session) return;

      await this.storage.deleteUploadFiles(userId, uploadId, true);
      await tx.delete(mediaUploadSessions).where(eq(mediaUploadSessions.id, uploadId));
    });
    return { cancelled: true };
  }
}
