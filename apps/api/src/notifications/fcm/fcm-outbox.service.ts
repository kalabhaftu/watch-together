import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { and, asc, eq, inArray, isNotNull, isNull, lt, lte, or } from 'drizzle-orm';
import { randomInt } from 'node:crypto';
import { DatabaseService } from '../../database/database.service.js';
import { OUTBOX_RETENTION_BATCH_SIZE, outboxRetentionCutoff, outboxRetentionDays } from '../../retention/outbox-retention.js';
import {
  notificationFcmDevices, notificationFcmOutbox, userNotificationPreferences, userNotifications, users,
} from '../../database/schema.js';
import { notificationPreferenceEnabled } from '../notification-preference-policy.js';
import { visibleNotificationKinds } from '../screening-notification-visibility.js';
import { FcmConfigService } from './fcm-config.service.js';
import { decryptFcmToken } from './fcm-token-crypto.js';
import { FcmTransportService } from './fcm-transport.service.js';

const MAX_ATTEMPTS = 8;
const CLAIM_LEASE_MS = 120_000;
const MAX_AGE_MS = 3_600_000;
const CLEANUP_INTERVAL_MS = 24 * 60 * 60_000;
type Claim = { id: string; attempts: number; deviceId: string; notificationId: string; createdAt: Date };

@Injectable()
export class FcmOutboxService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(FcmOutboxService.name);
  private timer: NodeJS.Timeout | undefined;
  private stopped = false;
  private lastCleanup = 0;
  private readonly retentionDays = outboxRetentionDays(process.env.PUSH_OUTBOX_RETENTION_DAYS, 'PUSH_OUTBOX_RETENTION_DAYS');

  constructor(
    private readonly database: DatabaseService,
    private readonly config: FcmConfigService,
    private readonly transport: FcmTransportService,
  ) {}

  onModuleInit(): void {
    if (!process.env.DATABASE_URL?.trim() || process.env.NODE_ENV === 'test') return;
    this.schedule(0);
  }

  onApplicationShutdown(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
  }

  private schedule(delay: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.poll(), delay);
    this.timer.unref();
  }

  private async poll(): Promise<void> {
    if (this.stopped) return;
    let delay = 15_000;
    try {
      await this.cleanup();
    } catch {
      this.logger.warn('Android notification outbox cleanup failed.');
    }
    try {
      const claim = await this.claim();
      if (claim) {
        await this.deliver(claim);
        delay = 250;
      }
    } catch {
      this.logger.warn('Android notification outbox processing failed.');
    } finally {
      this.schedule(delay);
    }
  }

  private async cleanup(): Promise<void> {
    const now = Date.now();
    if (now - this.lastCleanup < CLEANUP_INTERVAL_MS) return;
    const expired = await this.database.db.select({ id: notificationFcmOutbox.id }).from(notificationFcmOutbox)
      .where(and(lt(notificationFcmOutbox.createdAt, outboxRetentionCutoff(now, this.retentionDays)),
        or(isNotNull(notificationFcmOutbox.sentAt), isNotNull(notificationFcmOutbox.failedAt))))
      .limit(OUTBOX_RETENTION_BATCH_SIZE);
    if (expired.length) {
      await this.database.db.delete(notificationFcmOutbox).where(and(
        inArray(notificationFcmOutbox.id, expired.map((row) => row.id)),
        or(isNotNull(notificationFcmOutbox.sentAt), isNotNull(notificationFcmOutbox.failedAt)),
      ));
    }
    this.lastCleanup = expired.length === OUTBOX_RETENTION_BATCH_SIZE ? 0 : now;
  }

  private async claim(): Promise<Claim | null> {
    const now = new Date();
    const stale = new Date(now.getTime() - CLAIM_LEASE_MS);
    return this.database.db.transaction(async (tx) => {
      const pending = and(isNull(notificationFcmOutbox.sentAt), isNull(notificationFcmOutbox.failedAt));
      await tx.update(notificationFcmOutbox).set({ failedAt: now, claimedAt: null }).where(and(
        pending, eq(notificationFcmOutbox.attempts, MAX_ATTEMPTS),
        or(isNull(notificationFcmOutbox.claimedAt), lt(notificationFcmOutbox.claimedAt, stale)),
      ));
      const [candidate] = await tx.select({
        id: notificationFcmOutbox.id, attempts: notificationFcmOutbox.attempts,
        deviceId: notificationFcmOutbox.deviceId, notificationId: notificationFcmOutbox.notificationId,
        createdAt: notificationFcmOutbox.createdAt,
      }).from(notificationFcmOutbox).where(and(
        pending, lt(notificationFcmOutbox.attempts, MAX_ATTEMPTS), lte(notificationFcmOutbox.availableAt, now),
        or(isNull(notificationFcmOutbox.claimedAt), lt(notificationFcmOutbox.claimedAt, stale)),
      )).orderBy(asc(notificationFcmOutbox.availableAt), asc(notificationFcmOutbox.createdAt))
        .limit(1).for('update', { skipLocked: true });
      if (!candidate) return null;
      await tx.update(notificationFcmOutbox).set({ claimedAt: now, attempts: candidate.attempts + 1 })
        .where(eq(notificationFcmOutbox.id, candidate.id));
      return { ...candidate, attempts: candidate.attempts + 1 };
    });
  }

  private async deliver(claim: Claim): Promise<void> {
    const credentials = this.config.get();
    if (!credentials || Date.now() - claim.createdAt.getTime() > MAX_AGE_MS) {
      await this.finish(claim, false);
      return;
    }
    // Resolve ownership, permissions and read state immediately before delivery.
    const [target] = await this.database.db.select({
      userId: userNotifications.userId, kind: userNotifications.kind, encryptedToken: notificationFcmDevices.encryptedToken,
    }).from(userNotifications)
      .innerJoin(notificationFcmDevices, and(eq(notificationFcmDevices.id, claim.deviceId),
        eq(notificationFcmDevices.userId, userNotifications.userId)))
      .innerJoin(users, eq(users.id, userNotifications.userId))
      .where(and(eq(userNotifications.id, claim.notificationId), isNull(userNotifications.readAt),
        isNull(users.deletedAt), visibleNotificationKinds(true, true, true, true))).limit(1);
    if (!target) {
      await this.finish(claim, false);
      return;
    }
    const [preferences] = await this.database.db.select().from(userNotificationPreferences)
      .where(eq(userNotificationPreferences.userId, target.userId)).limit(1);
    if (!notificationPreferenceEnabled(target.kind, preferences)) {
      await this.finish(claim, false);
      return;
    }
    let token: string;
    try {
      token = decryptFcmToken(target.encryptedToken, credentials.encryptionKey);
    } catch {
      await this.finish(claim, false);
      return;
    }
    const result = await this.transport.send(token);
    if (result.outcome === 'unregistered') {
      // A token may have been rotated or transferred while the request was in flight.
      await this.database.db.delete(notificationFcmDevices).where(and(
        eq(notificationFcmDevices.id, claim.deviceId), eq(notificationFcmDevices.userId, target.userId),
        eq(notificationFcmDevices.encryptedToken, target.encryptedToken),
      ));
      await this.finish(claim, false);
      return;
    }
    if (result.outcome === 'retry' && claim.attempts < MAX_ATTEMPTS) {
      const delay = Math.max(result.retryAfterMs, Math.min(300_000, 60_000 * 2 ** (claim.attempts - 1))) + randomInt(0, 10_001);
      await this.database.db.update(notificationFcmOutbox)
        .set({ availableAt: new Date(Date.now() + delay), claimedAt: null }).where(this.currentClaim(claim));
      return;
    }
    await this.finish(claim, result.outcome === 'sent');
  }

  private currentClaim(claim: Claim) {
    return and(eq(notificationFcmOutbox.id, claim.id), eq(notificationFcmOutbox.attempts, claim.attempts),
      isNotNull(notificationFcmOutbox.claimedAt), isNull(notificationFcmOutbox.sentAt), isNull(notificationFcmOutbox.failedAt));
  }

  private async finish(claim: Claim, sent: boolean): Promise<void> {
    await this.database.db.update(notificationFcmOutbox)
      .set({ claimedAt: null, ...(sent ? { sentAt: new Date() } : { failedAt: new Date() }) })
      .where(this.currentClaim(claim));
  }
}
