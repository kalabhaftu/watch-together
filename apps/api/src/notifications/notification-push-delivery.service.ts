import {
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { and, asc, eq, gte, inArray, isNotNull, isNull, lte, lt, or } from 'drizzle-orm';
import { OUTBOX_RETENTION_BATCH_SIZE, outboxRetentionCutoff, outboxRetentionDays } from '../retention/outbox-retention.js';
import { DatabaseService } from '../database/database.service.js';
import { notificationPushOutbox, notificationPushSubscriptions, users } from '../database/schema.js';
import { NotificationPushConfigService } from './notification-push-config.js';
import { NotificationPushSenderService } from './notification-push-sender.service.js';
import { currentPushClaim } from './notification-push-claim.js';

const POLL_INTERVAL_MS = 5_000;
const MAX_POLL_BACKOFF_MS = 60_000;
const CLAIM_LEASE_MS = 2 * 60_000;
const MAX_ATTEMPTS = 8;
const RETRY_BASE_MS = 30_000;
const RETRY_MAX_MS = 5 * 60_000;
const CLEANUP_INTERVAL_MS = 24 * 60 * 60_000;

@Injectable()
export class NotificationPushDeliveryService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(NotificationPushDeliveryService.name);
  private timer: NodeJS.Timeout | undefined;
  private stopped = false;
  private warnedNoVapid = false;
  private pollDelayMs = POLL_INTERVAL_MS;
  private lastCleanupAt = 0;
  private readonly retentionDays = outboxRetentionDays(process.env.PUSH_OUTBOX_RETENTION_DAYS, 'PUSH_OUTBOX_RETENTION_DAYS');

  constructor(
    private readonly database: DatabaseService,
    private readonly config: NotificationPushConfigService,
    private readonly sender: NotificationPushSenderService,
  ) {}

  onModuleInit(): void {
    if (!process.env.DATABASE_URL?.trim() || process.env.NODE_ENV === 'test') return;
    this.schedule(0);
  }

  onApplicationShutdown(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
  }

  private schedule(delayMs = POLL_INTERVAL_MS): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.poll(), delayMs);
    this.timer.unref();
  }

  private async poll(): Promise<void> {
    if (this.stopped) return;
    try {
      await this.pruneOldTerminalJobs();
    } catch (error) {
      this.logger.warn(`Web Push outbox cleanup failed${this.safeErrorCode(error)}.`);
    }
    try {
      if (!this.config.getVapidDetails()) {
        if (!this.warnedNoVapid) {
          this.logger.warn('Web Push delivery is idle until VAPID keys are configured.');
          this.warnedNoVapid = true;
        }
        await this.discardPendingJobsWithoutVapid();
        this.pollDelayMs = MAX_POLL_BACKOFF_MS;
      } else {
        this.warnedNoVapid = false;
        const job = await this.claimNext();
        if (job) {
          const result = await this.sender.deliver(job);
          if (result.retry) {
            await this.retry(job.id, job.attempts, result.lastStatusCode);
          } else {
            await this.markSent(job.id, job.attempts, result.lastStatusCode);
          }
          this.pollDelayMs = POLL_INTERVAL_MS;
        } else {
          this.pollDelayMs = POLL_INTERVAL_MS;
        }
      }
    } catch (error) {
      this.logger.warn(`Web Push outbox polling failed${this.safeErrorCode(error)}.`);
      this.pollDelayMs = Math.min(this.pollDelayMs * 2, MAX_POLL_BACKOFF_MS);
    } finally {
      this.schedule(this.pollDelayMs);
    }
  }

  private async discardPendingJobsWithoutVapid(): Promise<void> {
    const now = new Date();
    await this.database.db
      .update(notificationPushOutbox)
      .set({ failedAt: now, claimedAt: null })
      .where(and(isNull(notificationPushOutbox.sentAt), isNull(notificationPushOutbox.failedAt)));
  }

  private async pruneOldTerminalJobs(): Promise<void> {
    const now = Date.now();
    if (now - this.lastCleanupAt < CLEANUP_INTERVAL_MS) return;
    const olderThan = outboxRetentionCutoff(now, this.retentionDays);
    const terminal = or(isNotNull(notificationPushOutbox.sentAt), isNotNull(notificationPushOutbox.failedAt));
    const rows = await this.database.db.select({ id: notificationPushOutbox.id }).from(notificationPushOutbox)
      .where(and(lt(notificationPushOutbox.createdAt, olderThan), terminal)).limit(OUTBOX_RETENTION_BATCH_SIZE);
    if (rows.length) {
      await this.database.db.delete(notificationPushOutbox).where(and(
        inArray(notificationPushOutbox.id, rows.map((row) => row.id)),
        lt(notificationPushOutbox.createdAt, olderThan), terminal,
      ));
    }
    await this.database.db
      .delete(notificationPushSubscriptions)
      .where(lte(notificationPushSubscriptions.expirationTime, new Date(now)));
    this.lastCleanupAt = rows.length === OUTBOX_RETENTION_BATCH_SIZE ? 0 : now;
  }

  private async claimNext() {
    const now = new Date();
    const staleClaimBefore = new Date(now.getTime() - CLAIM_LEASE_MS);
    return this.database.db.transaction(async (tx) => {
      await tx
        .update(notificationPushOutbox)
        .set({ failedAt: now, claimedAt: null })
        .where(and(
          isNull(notificationPushOutbox.sentAt),
          isNull(notificationPushOutbox.failedAt),
          gte(notificationPushOutbox.attempts, MAX_ATTEMPTS),
          or(isNull(notificationPushOutbox.claimedAt), lt(notificationPushOutbox.claimedAt, staleClaimBefore)),
        ));
      const [candidate] = await tx
        .select()
        .from(notificationPushOutbox)
        .where(and(
          isNull(notificationPushOutbox.sentAt),
          isNull(notificationPushOutbox.failedAt),
          lt(notificationPushOutbox.attempts, MAX_ATTEMPTS),
          lte(notificationPushOutbox.availableAt, now),
          or(isNull(notificationPushOutbox.claimedAt), lt(notificationPushOutbox.claimedAt, staleClaimBefore)),
        ))
        .orderBy(asc(notificationPushOutbox.availableAt), asc(notificationPushOutbox.createdAt))
        .limit(1)
        .for('update', { skipLocked: true });
      if (!candidate) return null;
      const [activeAccount] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, candidate.userId), isNull(users.deletedAt)))
        .limit(1);
      if (!activeAccount) {
        await tx
          .update(notificationPushOutbox)
          .set({ failedAt: now, claimedAt: null })
          .where(eq(notificationPushOutbox.id, candidate.id));
        return null;
      }
      const [claimed] = await tx
        .update(notificationPushOutbox)
        .set({ claimedAt: now, attempts: candidate.attempts + 1 })
        .where(eq(notificationPushOutbox.id, candidate.id))
        .returning();
      return claimed ?? null;
    });
  }

  private async markSent(id: string, attempts: number, statusCode: number | null): Promise<void> {
    await this.database.db
      .update(notificationPushOutbox)
      .set({ sentAt: new Date(), claimedAt: null, lastStatusCode: statusCode })
      .where(currentPushClaim(id, attempts));
  }

  private async retry(id: string, attempts: number, statusCode: number | null): Promise<void> {
    const now = new Date();
    const failedAt = attempts >= MAX_ATTEMPTS ? now : null;
    const retryDelay = Math.min(RETRY_BASE_MS * 2 ** Math.max(0, attempts - 1), RETRY_MAX_MS);
    await this.database.db
      .update(notificationPushOutbox)
      .set({
        availableAt: new Date(now.getTime() + retryDelay),
        claimedAt: null,
        failedAt,
        lastStatusCode: statusCode,
      })
      .where(currentPushClaim(id, attempts));
  }

  private safeErrorCode(error: unknown): string {
    if (typeof error !== 'object' || error === null || !('code' in error)) return '';
    const code = error.code;
    return typeof code === 'string' && /^[A-Za-z0-9_]+$/.test(code) ? ` (${code})` : '';
  }
}
