import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { and, desc, eq, inArray, isNotNull, lte } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { mediaUploadSessions, users } from '../database/schema.js';
import { LocalMediaStorageService } from './local-media-storage.service.js';

const STORAGE_RECONCILE_INTERVAL_MS = 5 * 60 * 1_000;
const STORAGE_RECONCILE_BATCH_SIZE = 200;

@Injectable()
export class MediaStorageReconcilerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(MediaStorageReconcilerService.name);
  private timer: ReturnType<typeof setInterval> | undefined;
  private running = false;

  constructor(
    private readonly database: DatabaseService,
    private readonly storage: LocalMediaStorageService,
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
      const ownerIds = await this.storage.listOwnerDirectoryIds();
      for (let offset = 0; offset < ownerIds.length; offset += STORAGE_RECONCILE_BATCH_SIZE) {
        const batch = ownerIds.slice(offset, offset + STORAGE_RECONCILE_BATCH_SIZE);
        const tombstones = await this.database.db
          .select({ id: users.id })
          .from(users)
          .where(and(inArray(users.id, batch), isNotNull(users.deletedAt)));
        for (const tombstone of tombstones) await this.storage.deleteOwnerData(tombstone.id);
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
      .where(lte(mediaUploadSessions.expiresAt, now))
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
        ));
    }
  }
}
