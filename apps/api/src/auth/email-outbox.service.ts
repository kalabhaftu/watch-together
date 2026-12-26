import {
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { and, asc, eq, gt, gte, isNotNull, isNull, lt, lte, or } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { authChallenges, authEmailOutbox, users } from '../database/schema.js';
import { hashOpaqueToken } from './crypto.js';
import { decryptEmailToken } from './email-outbox-crypto.js';
import { clearExpiredEmailChangeDestinations, EMAIL_CHANGE_RETENTION_BATCH_SIZE } from './email-change-retention.js';
import { EmailDeliveryService, type EmailDelivery } from './email-delivery.service.js';

const OUTBOX_POLL_INTERVAL_MS = 2_500;
const OUTBOX_CLAIM_LEASE_MS = 60_000;
const OUTBOX_MAX_ATTEMPTS = 8;
const OUTBOX_RETRY_BASE_MS = 30_000;
const OUTBOX_RETRY_MAX_MS = 5 * 60_000;
const OUTBOX_TERMINAL_RETENTION_MS = 30 * 24 * 60 * 60 * 1_000;
const OUTBOX_MAX_POLL_BACKOFF_MS = 60_000;
const EMAIL_CHANGE_RETENTION_INTERVAL_MS = 60 * 60_000;

@Injectable()
export class EmailOutboxService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(EmailOutboxService.name);
  private timer: NodeJS.Timeout | undefined;
  private stopped = false;
  private warnedDeliveryConfig = false;
  private pollDelayMs = OUTBOX_POLL_INTERVAL_MS;
  private lastCleanupAt = 0;
  private lastEmailChangeCleanupAt = 0;

  constructor(
    private readonly database: DatabaseService,
    private readonly emailDelivery: EmailDeliveryService,
  ) {}

  onModuleInit(): void {
    if (!process.env.DATABASE_URL?.trim() || process.env.NODE_ENV === 'test') return;
    this.schedule(0);
  }

  onApplicationShutdown(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
  }

  private schedule(delayMs = OUTBOX_POLL_INTERVAL_MS): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.poll(), delayMs);
    this.timer.unref();
  }

  private async poll(): Promise<void> {
    if (this.stopped) return;
    await this.clearEmailChangeDestinations();
    try {
      const normalPolling = await this.deliverOne();
      if (normalPolling) this.pollDelayMs = OUTBOX_POLL_INTERVAL_MS;
    } catch (error) {
      this.logger.warn(`Account email outbox polling failed${this.safeErrorCode(error)}.`);
      this.pollDelayMs = Math.min(this.pollDelayMs * 2, OUTBOX_MAX_POLL_BACKOFF_MS);
    } finally {
      this.schedule(this.pollDelayMs);
    }
  }

  private async clearEmailChangeDestinations(): Promise<void> {
    const now = Date.now();
    if (now - this.lastEmailChangeCleanupAt < EMAIL_CHANGE_RETENTION_INTERVAL_MS) return;
    // Retry failures on the next interval without interrupting email delivery.
    this.lastEmailChangeCleanupAt = now;
    try {
      const cleared = await clearExpiredEmailChangeDestinations(this.database.db, new Date(now));
      // Drain a backlog in bounded batches on subsequent polls.
      if (cleared === EMAIL_CHANGE_RETENTION_BATCH_SIZE) this.lastEmailChangeCleanupAt = 0;
    } catch (error) {
      this.logger.warn(`Email change retention cleanup failed${this.safeErrorCode(error)}.`);
    }
  }

  private async deliverOne(): Promise<boolean> {
    let delivery: EmailDelivery;
    try {
      delivery = this.emailDelivery.getDelivery();
    } catch {
      if (!this.warnedDeliveryConfig) {
        this.logger.warn('Account email outbox is idle until email delivery is configured.');
        this.warnedDeliveryConfig = true;
      }
      this.pollDelayMs = OUTBOX_MAX_POLL_BACKOFF_MS;
      return false;
    }
    if (delivery.kind !== 'resend') {
      this.pollDelayMs = OUTBOX_MAX_POLL_BACKOFF_MS;
      return false;
    }
    this.warnedDeliveryConfig = false;

    await this.pruneOldTerminalJobs();
    const job = await this.claimNext();
    if (!job) return true;
    await this.send(job, delivery);
    return true;
  }

  private async pruneOldTerminalJobs(): Promise<void> {
    const now = Date.now();
    if (now - this.lastCleanupAt < 24 * 60 * 60 * 1_000) return;
    const olderThan = new Date(now - OUTBOX_TERMINAL_RETENTION_MS);
    await this.database.db
      .delete(authEmailOutbox)
      .where(
        and(
          lt(authEmailOutbox.createdAt, olderThan),
          or(isNotNull(authEmailOutbox.deliveredAt), isNotNull(authEmailOutbox.failedAt)),
        ),
      );
    this.lastCleanupAt = now;
  }

  private async claimNext() {
    const now = new Date();
    const staleClaimBefore = new Date(now.getTime() - OUTBOX_CLAIM_LEASE_MS);
    return this.database.db.transaction(async (tx) => {
      // If the process died after its final allowed claim, close it after the lease expires.
      await tx
        .update(authEmailOutbox)
        .set({ failedAt: now, claimedAt: null })
        .where(
          and(
            isNull(authEmailOutbox.deliveredAt),
            isNull(authEmailOutbox.failedAt),
            gte(authEmailOutbox.attempts, OUTBOX_MAX_ATTEMPTS),
            or(isNull(authEmailOutbox.claimedAt), lt(authEmailOutbox.claimedAt, staleClaimBefore)),
          ),
        );
      const [candidate] = await tx
        .select()
        .from(authEmailOutbox)
        .where(
          and(
            isNull(authEmailOutbox.deliveredAt),
            isNull(authEmailOutbox.failedAt),
            lt(authEmailOutbox.attempts, OUTBOX_MAX_ATTEMPTS),
            lte(authEmailOutbox.availableAt, now),
            or(isNull(authEmailOutbox.claimedAt), lt(authEmailOutbox.claimedAt, staleClaimBefore)),
          ),
        )
        .orderBy(asc(authEmailOutbox.availableAt), asc(authEmailOutbox.createdAt))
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
          .update(authEmailOutbox)
          .set({ failedAt: now, claimedAt: null })
          .where(eq(authEmailOutbox.id, candidate.id));
        return null;
      }
      const [claimed] = await tx
        .update(authEmailOutbox)
        .set({ claimedAt: now, attempts: candidate.attempts + 1 })
        .where(eq(authEmailOutbox.id, candidate.id))
        .returning();
      return claimed ?? null;
    });
  }

  private async send(
    job: NonNullable<Awaited<ReturnType<EmailOutboxService['claimNext']>>>,
    delivery: Extract<EmailDelivery, { kind: 'resend' }>,
  ): Promise<void> {
    if (job.attempts > OUTBOX_MAX_ATTEMPTS) {
      await this.markFailed(job.id);
      return;
    }

    let token: string;
    try {
      token = decryptEmailToken(job);
    } catch {
      this.logger.error('An account email outbox payload could not be decrypted; the job was discarded.');
      await this.markFailed(job.id);
      return;
    }

    const tokenHash = hashOpaqueToken(token);
    const now = new Date();
    const [challenge] = await this.database.db
      .select({ id: authChallenges.id, pendingEmail: authChallenges.pendingEmail })
      .from(authChallenges)
      .innerJoin(users, eq(users.id, authChallenges.userId))
      .where(
        and(
          eq(authChallenges.userId, job.userId),
          eq(authChallenges.purpose, job.purpose),
          eq(authChallenges.tokenHash, tokenHash),
          isNull(authChallenges.consumedAt),
          gt(authChallenges.expiresAt, now),
          isNull(users.deletedAt),
        ),
      )
      .limit(1);
    if (!challenge) {
      await this.markFailed(job.id);
      return;
    }

    const [account] = await this.database.db.select({ email: users.email }).from(users)
      .where(and(eq(users.id, job.userId), isNull(users.deletedAt))).limit(1);
    // Resolve the destination from the exact token-matched challenge, so a newer
    // email-change request can never redirect an older token to a different address.
    const recipient = job.purpose === 'change_email' ? challenge.pendingEmail : account?.email;
    if (!account || !recipient) {
      await this.markFailed(job.id);
      return;
    }

    const path = job.purpose === 'verify_email' ? '/verify'
      : job.purpose === 'change_email' ? '/change-email' : '/reset-password';
    const link = new URL(path, delivery.webUrl);
    link.hash = `token=${token}`;
    // The account and challenge are rechecked immediately before delivery, but a provider request already in flight cannot be recalled.
    const sent = job.purpose === 'verify_email'
      ? await this.emailDelivery.sendVerificationEmail(recipient, link, delivery)
      : job.purpose === 'change_email'
        ? await this.emailDelivery.sendEmailChangeVerification(recipient, link, delivery)
        : await this.emailDelivery.sendPasswordResetEmail(recipient, link, delivery);
    if (sent) {
      await this.database.db
        .update(authEmailOutbox)
        .set({ deliveredAt: new Date(), claimedAt: null })
        .where(eq(authEmailOutbox.id, job.id));
      return;
    }

    const failedAt = job.attempts >= OUTBOX_MAX_ATTEMPTS ? new Date() : null;
    const retryDelay = Math.min(
      OUTBOX_RETRY_BASE_MS * 2 ** Math.max(0, job.attempts - 1),
      OUTBOX_RETRY_MAX_MS,
    );
    await this.database.db
      .update(authEmailOutbox)
      .set({
        availableAt: new Date(Date.now() + retryDelay),
        claimedAt: null,
        failedAt,
      })
      .where(eq(authEmailOutbox.id, job.id));
    if (failedAt) this.logger.warn('An account email outbox job exhausted its retries.');
  }

  private async markFailed(id: string): Promise<void> {
    await this.database.db
      .update(authEmailOutbox)
      .set({ failedAt: new Date(), claimedAt: null })
      .where(eq(authEmailOutbox.id, id));
  }

  private safeErrorCode(error: unknown): string {
    if (typeof error !== 'object' || error === null || !('code' in error)) return '';
    const code = error.code;
    return typeof code === 'string' && /^[A-Za-z0-9_]+$/.test(code) ? ` (${code})` : '';
  }
}
