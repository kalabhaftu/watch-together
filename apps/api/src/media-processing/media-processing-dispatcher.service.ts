import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, lte, lt, or, sql } from 'drizzle-orm';
import { mediaProcessingJobs, users } from '../database/schema.js';
import { DatabaseService } from '../database/database.service.js';
import { MediaProcessingQueueService } from './media-processing-queue.service.js';

const DISPATCH_INTERVAL_MS = 5_000;
const DISPATCH_BATCH_SIZE = 50;
const REDIS_RETRY_DELAY_MS = 10_000;
const LOST_QUEUE_JOB_RETRY_MS = 60_000;

@Injectable()
export class MediaProcessingDispatcherService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(MediaProcessingDispatcherService.name);
  private timer: ReturnType<typeof setInterval> | undefined;
  private running = false;

  constructor(
    private readonly database: DatabaseService,
    private readonly queue: MediaProcessingQueueService,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.queue.isConfigured() || !process.env.DATABASE_URL?.trim()) {
      this.logger.warn('Media processing is idle until MEDIA_PROCESSING_ENABLED, DATABASE_URL, and REDIS_URL are configured.');
      return;
    }
    void this.dispatchBatch();
    this.timer = setInterval(() => void this.dispatchBatch(), DISPATCH_INTERVAL_MS);
    this.timer.unref?.();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async dispatchBatch(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const now = new Date();
      const retryBefore = new Date(now.getTime() - LOST_QUEUE_JOB_RETRY_MS);
      const owners = await this.database.db
        .select({ ownerId: mediaProcessingJobs.ownerId })
        .from(mediaProcessingJobs)
        .where(and(
          inArray(mediaProcessingJobs.state, ['waiting_capacity', 'queued']),
          lte(mediaProcessingJobs.nextDispatchAt, now),
          or(isNull(mediaProcessingJobs.dispatchedAt), lt(mediaProcessingJobs.dispatchedAt, retryBefore)),
        ))
        .groupBy(mediaProcessingJobs.ownerId)
        .orderBy(
          asc(sql`min(${mediaProcessingJobs.nextDispatchAt})`),
          asc(sql`min(${mediaProcessingJobs.createdAt})`),
          asc(mediaProcessingJobs.ownerId),
        )
        .limit(DISPATCH_BATCH_SIZE);

      for (const { ownerId } of owners) await this.dispatchOne(ownerId, now);
    } catch (error) {
      this.logger.warn(`Media job dispatch pass failed${databaseErrorCode(error)}.`);
    } finally {
      this.running = false;
    }
  }

  private async dispatchOne(ownerId: string, now: Date): Promise<void> {
    const job = await this.database.db.transaction(async (tx) => {
      const [owner] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, ownerId))
        .for('update')
        .limit(1);
      if (!owner) return null;

      const [counts] = await tx
        .select({
          active: sql<number>`count(*) filter (where ${mediaProcessingJobs.state} in ('probing', 'cancel_requested'))::int`,
          queued: sql<number>`count(*) filter (where ${mediaProcessingJobs.state} = 'queued')::int`,
        })
        .from(mediaProcessingJobs)
        .where(eq(mediaProcessingJobs.ownerId, ownerId));
      if ((counts?.active ?? 0) >= 1 || (counts?.queued ?? 0) >= 2) return null;

      const retryBefore = new Date(now.getTime() - LOST_QUEUE_JOB_RETRY_MS);
      const [candidate] = await tx
        .select({
          id: mediaProcessingJobs.id,
          ownerId: mediaProcessingJobs.ownerId,
          assetId: mediaProcessingJobs.assetId,
          state: mediaProcessingJobs.state,
        })
        .from(mediaProcessingJobs)
        .where(and(
          eq(mediaProcessingJobs.ownerId, ownerId),
          inArray(mediaProcessingJobs.state, ['waiting_capacity', 'queued']),
          lte(mediaProcessingJobs.nextDispatchAt, now),
          or(isNull(mediaProcessingJobs.dispatchedAt), lt(mediaProcessingJobs.dispatchedAt, retryBefore)),
        ))
        .orderBy(asc(mediaProcessingJobs.createdAt), asc(mediaProcessingJobs.id))
        .for('update', { skipLocked: true })
        .limit(1);
      if (!candidate) return null;

      if (candidate.state === 'waiting_capacity') {
        await tx.update(mediaProcessingJobs).set({
          state: 'queued',
          stage: 'dispatch',
          progressPercent: null,
          dispatchAttemptCount: sql`${mediaProcessingJobs.dispatchAttemptCount} + 1`,
          updatedAt: now,
        }).where(eq(mediaProcessingJobs.id, candidate.id));
      }
      return candidate;
    });
    if (!job) return;

    try {
      await this.queue.enqueue({ jobId: job.id, ownerId: job.ownerId, assetId: job.assetId });
      await this.database.db.update(mediaProcessingJobs).set({
        dispatchedAt: now,
        nextDispatchAt: new Date(now.getTime() + LOST_QUEUE_JOB_RETRY_MS),
        updatedAt: now,
      }).where(and(eq(mediaProcessingJobs.id, job.id), eq(mediaProcessingJobs.state, 'queued')));
    } catch (error) {
      const retryAt = new Date(now.getTime() + REDIS_RETRY_DELAY_MS);
      await this.database.db.update(mediaProcessingJobs).set({
        dispatchAttemptCount: sql`${mediaProcessingJobs.dispatchAttemptCount} + 1`,
        nextDispatchAt: retryAt,
        dispatchedAt: null,
        updatedAt: now,
      }).where(and(eq(mediaProcessingJobs.id, job.id), eq(mediaProcessingJobs.state, 'queued'))).catch(() => undefined);
      this.logger.warn(`Media job could not be queued${queueErrorCode(error)}.`);
    }
  }
}

function databaseErrorCode(error: unknown): string {
  if (typeof error !== 'object' || error === null || !('code' in error)) return '';
  const code = error.code;
  return typeof code === 'string' && /^[A-Z0-9_]{1,32}$/.test(code) ? ` (${code})` : '';
}

function queueErrorCode(error: unknown): string {
  return databaseErrorCode(error);
}
