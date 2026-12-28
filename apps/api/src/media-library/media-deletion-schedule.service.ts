import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { and, asc, eq, isNotNull, isNull, lte, or } from 'drizzle-orm';
import type { MediaDeletionSchedule } from '../../../../packages/contracts/media-library.js';
import { DatabaseService } from '../database/database.service.js';
import { mediaAssets } from '../database/schema.js';
import { MEDIA_DELETE_LEASE_MS, MediaAssetDeletionService } from './media-asset-deletion.service.js';

const CHECK_INTERVAL_MS = 60_000;
const BATCH_SIZE = 50;
const MIN_DELAY_MS = 60_000;
const MAX_DELAY_MS = 365 * 24 * 60 * 60 * 1_000;

@Injectable()
export class MediaDeletionScheduleService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(MediaDeletionScheduleService.name);
  private timer: ReturnType<typeof setInterval> | undefined;
  private running = false;

  constructor(
    private readonly database: DatabaseService,
    private readonly deletion: MediaAssetDeletionService,
  ) {}

  onApplicationBootstrap(): void {
    void this.runDue();
    this.timer = setInterval(() => void this.runDue(), CHECK_INTERVAL_MS);
    this.timer.unref?.();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async update(userId: string, assetId: string, input: MediaDeletionSchedule): Promise<MediaDeletionSchedule> {
    const date = input.deleteAt === null ? null : new Date(input.deleteAt);
    const now = Date.now();
    if (date && (!Number.isFinite(date.getTime()) || date.getTime() < now + MIN_DELAY_MS || date.getTime() > now + MAX_DELAY_MS)) {
      throw new BadRequestException('Deletion must be scheduled between 1 minute and 365 days from now.');
    }
    return this.database.db.transaction(async (tx) => {
      const [asset] = await tx.select({ claimedAt: mediaAssets.deleteClaimedAt }).from(mediaAssets)
        .where(and(eq(mediaAssets.ownerId, userId), eq(mediaAssets.id, assetId))).for('update').limit(1);
      if (!asset) throw new NotFoundException('Media library item not found.');
      if (asset.claimedAt) throw new ConflictException('Media deletion has already started.');
      await tx.update(mediaAssets).set({ deleteAt: date, deleteRetryAt: null })
        .where(and(eq(mediaAssets.ownerId, userId), eq(mediaAssets.id, assetId)));
      return { deleteAt: date?.toISOString() ?? null };
    });
  }

  private async runDue(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const now = new Date();
      const due = await this.database.db.select({
        id: mediaAssets.id, ownerId: mediaAssets.ownerId, deleteAt: mediaAssets.deleteAt,
      }).from(mediaAssets).where(and(
        or(lte(mediaAssets.deleteAt, now), isNotNull(mediaAssets.deleteClaimedAt)),
        or(isNull(mediaAssets.deleteRetryAt), lte(mediaAssets.deleteRetryAt, now)),
      )).orderBy(asc(mediaAssets.deleteAt), asc(mediaAssets.id)).limit(BATCH_SIZE);
      for (const asset of due) {
        try {
          await this.deletion.removeScheduled(asset.ownerId, asset.id);
        } catch {
          this.logger.warn(`Scheduled media deletion failed for ${asset.id}; retrying later.`);
          // Avoid starving later items if an asset repeatedly fails before it can be claimed.
          await this.database.db.update(mediaAssets).set({ deleteRetryAt: new Date(Date.now() + MEDIA_DELETE_LEASE_MS) })
            .where(and(
              eq(mediaAssets.ownerId, asset.ownerId), eq(mediaAssets.id, asset.id),
              asset.deleteAt ? eq(mediaAssets.deleteAt, asset.deleteAt) : isNull(mediaAssets.deleteAt),
              or(isNotNull(mediaAssets.deleteClaimedAt), lte(mediaAssets.deleteAt, now)),
            ));
        }
      }
    } catch {
      this.logger.warn('Scheduled media deletion could not finish; retrying later.');
    } finally {
      this.running = false;
    }
  }
}
