import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { MEDIA_UPLOAD_PART_BYTES, type MediaUploadPartResponse } from '../../../../packages/contracts/media-library.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { mediaUploadParts, mediaUploadSessions, users } from '../database/schema.js';
import { LocalMediaStorageService, type StagedMediaPart } from './local-media-storage.service.js';
import { MediaUploadLockService } from './media-upload-lock.service.js';
import { MediaUploadSessionsService } from './media-upload-sessions.service.js';
import type { Readable } from 'node:stream';

const PART_UPLOADS_PER_HOUR = 2_000;

@Injectable()
export class MediaUploadPartsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly storage: LocalMediaStorageService,
    private readonly locks: MediaUploadLockService,
    private readonly sessions: MediaUploadSessionsService,
  ) {}

  async uploadPart(
    userId: string,
    uploadId: string,
    partNumber: number,
    expectedSha256: string,
    body: Readable,
  ): Promise<MediaUploadPartResponse> {
    await this.rateLimiter.consumeShared('media-upload-part', userId, PART_UPLOADS_PER_HOUR, 60 * 60 * 1_000);
    return this.locks.run(uploadId, () => this.uploadPartLocked(
      userId,
      uploadId,
      partNumber,
      expectedSha256,
      body,
    ));
  }

  private async uploadPartLocked(
    userId: string,
    uploadId: string,
    partNumber: number,
    expectedSha256: string,
    body: Readable,
  ): Promise<MediaUploadPartResponse> {
    if (!/^[0-9a-f]{64}$/.test(expectedSha256)) throw new BadRequestException('Part checksum is invalid.');

    const upload = await this.sessions.findUpload(userId, uploadId);
    if (!Number.isSafeInteger(partNumber) || partNumber < 0 || partNumber >= upload.partCount) {
      throw new BadRequestException('Part number is outside this upload.');
    }
    const expectedBytes = Math.min(
      MEDIA_UPLOAD_PART_BYTES,
      upload.fileSizeBytes - partNumber * MEDIA_UPLOAD_PART_BYTES,
    );
    let staged: StagedMediaPart;
    try {
      staged = await this.storage.stagePart(
        userId,
        uploadId,
        partNumber,
        body,
        expectedBytes,
        expectedSha256,
      );
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      if (code === 'MEDIA_PART_TOO_LARGE') throw new PayloadTooLargeException('Upload part exceeds its allowed size.');
      if (code === 'MEDIA_PART_CHECKSUM_MISMATCH') throw new BadRequestException('Upload part size or checksum did not match.');
      throw new InternalServerErrorException('Upload storage could not write this part.');
    }

    try {
      await this.database.db.transaction(async (tx) => {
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
            expiresAt: mediaUploadSessions.expiresAt,
            completionState: mediaUploadSessions.completionState,
            completionError: mediaUploadSessions.completionError,
          })
          .from(mediaUploadSessions)
          .where(and(eq(mediaUploadSessions.id, uploadId), eq(mediaUploadSessions.ownerId, userId)))
          .for('update')
          .limit(1);
        if (!current || current.expiresAt <= new Date()) throw new NotFoundException('Upload session not found.');
        if (current.completionState === 'processing' ||
          (current.completionState === 'failed' && current.completionError === 'invalid_container')) {
          throw new ConflictException('This upload cannot accept more parts.');
        }

        const [existing] = await tx
          .select({ sizeBytes: mediaUploadParts.sizeBytes, sha256: mediaUploadParts.sha256 })
          .from(mediaUploadParts)
          .where(and(
            eq(mediaUploadParts.uploadSessionId, uploadId),
            eq(mediaUploadParts.partNumber, partNumber),
          ))
          .limit(1);
        if (existing) {
          if (existing.sizeBytes !== staged.sizeBytes || existing.sha256 !== staged.sha256) {
            throw new ConflictException('This upload part was already stored with different content.');
          }
          const part = { partNumber, sizeBytes: staged.sizeBytes, sha256: staged.sha256 };
          if (!(await this.storage.hasPart(userId, uploadId, part, true))) {
            await this.storage.finalizePart(userId, uploadId, partNumber, staged);
          }
          return;
        }

        await tx.insert(mediaUploadParts).values({
          uploadSessionId: uploadId,
          partNumber,
          sizeBytes: staged.sizeBytes,
          sha256: staged.sha256,
        });
        await this.storage.finalizePart(userId, uploadId, partNumber, staged);
        await tx.update(mediaUploadSessions)
          .set({ completionState: 'uploading', completionError: null })
          .where(eq(mediaUploadSessions.id, uploadId));
      });
      await this.storage.discardStagedPart(staged);
      return { partNumber, sizeBytes: staged.sizeBytes, sha256: staged.sha256 };
    } catch (error) {
      await this.storage.discardStagedPart(staged).catch(() => undefined);
      throw error;
    }
  }
}
