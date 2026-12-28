import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { MediaAsset } from '../../../../packages/contracts/media-library.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { mediaAssets, mediaUploadSessions, users } from '../database/schema.js';
import { LocalMediaStorageService } from './local-media-storage.service.js';
import { MediaUploadLockService } from './media-upload-lock.service.js';
import { MediaUploadSessionsService } from './media-upload-sessions.service.js';
import { MediaUploadCompletionWorkerService } from './media-upload-completion-worker.service.js';

const UPLOAD_ACTIONS_PER_HOUR = 120;

type CompletionResponse = { upload: Awaited<ReturnType<MediaUploadSessionsService['toUpload']>> } | { item: MediaAsset };

@Injectable()
export class MediaUploadCompletionService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly storage: LocalMediaStorageService,
    private readonly locks: MediaUploadLockService,
    private readonly sessions: MediaUploadSessionsService,
    private readonly worker: MediaUploadCompletionWorkerService,
  ) {}

  async completeUpload(userId: string, uploadId: string): Promise<CompletionResponse> {
    await this.rateLimiter.consumeShared('media-upload-complete', userId, UPLOAD_ACTIONS_PER_HOUR, 60 * 60 * 1_000);
    return this.locks.run(uploadId, async () => {
      const completed = await this.sessions.findAsset(userId, uploadId);
      if (completed) return { item: completed };

      const upload = await this.sessions.findUpload(userId, uploadId, true);
      if (upload.completionState === 'processing' ||
        (upload.completionState === 'failed' && upload.completionError === 'invalid_container')) {
        return { upload: await this.sessions.toUpload(upload) };
      }

      const active = await this.worker.markForCompletion(userId, upload);
      return { upload: await this.sessions.toUpload(active) };
    });
  }

  async cancelUpload(userId: string, uploadId: string): Promise<{ cancelled: true }> {
    try {
      const current = await this.sessions.getUpload(userId, uploadId);
      if ('item' in current) throw new ConflictException('This upload is already complete.');
      if (current.upload.completionState === 'processing') {
        throw new ConflictException('This upload is being finalized and can no longer be canceled.');
      }
    } catch (error) {
      if (!(error instanceof NotFoundException)) throw error;
    }
    return this.locks.run(uploadId, () => this.cancelUploadLocked(userId, uploadId));
  }

  private async cancelUploadLocked(userId: string, uploadId: string): Promise<{ cancelled: true }> {
    await this.rateLimiter.consumeShared('media-upload-cancel', userId, UPLOAD_ACTIONS_PER_HOUR, 60 * 60 * 1_000);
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
        .select({ id: mediaUploadSessions.id, completionState: mediaUploadSessions.completionState })
        .from(mediaUploadSessions)
        .where(and(eq(mediaUploadSessions.id, uploadId), eq(mediaUploadSessions.ownerId, userId)))
        .for('update')
        .limit(1);
      if (!session) return;
      if (session.completionState === 'processing') {
        throw new ConflictException('This upload is being finalized and can no longer be canceled.');
      }

      // Keep file removal under the same upload lock and account transaction as session deletion.
      await this.storage.deleteUploadFiles(userId, uploadId, true);
      await tx.delete(mediaUploadSessions).where(eq(mediaUploadSessions.id, uploadId));
    });
    return { cancelled: true };
  }
}
