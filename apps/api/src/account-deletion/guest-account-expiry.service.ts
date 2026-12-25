import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { and, asc, eq, gt, isNull, lte, or } from 'drizzle-orm';
import { GUEST_ACCOUNT_LIFETIME_MS } from '../auth/auth.constants.js';
import { DatabaseService } from '../database/database.service.js';
import { users } from '../database/schema.js';
import { AccountDeletionService } from './account-deletion.service.js';

const SWEEP_INTERVAL_MS = 15 * 60 * 1_000;
const SWEEP_BATCH_SIZE = 100;

type ExpiredGuestRow = { id: string; createdAt: Date };

@Injectable()
export class GuestAccountExpiryService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(GuestAccountExpiryService.name);
  private timer: ReturnType<typeof setInterval> | undefined;
  private running = false;

  constructor(
    private readonly database: DatabaseService,
    private readonly deletion: AccountDeletionService,
  ) {}

  onApplicationBootstrap(): void {
    void this.sweep();
    this.timer = setInterval(() => void this.sweep(), SWEEP_INTERVAL_MS);
    this.timer.unref?.();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async sweep(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const cutoff = new Date(Date.now() - GUEST_ACCOUNT_LIFETIME_MS);
      let cursor: { createdAt: Date; id: string } | null = null;
      let expiredCount = 0;
      for (;;) {
        const batch: ExpiredGuestRow[] = await this.database.db
          .select({ id: users.id, createdAt: users.createdAt })
          .from(users)
          .where(and(
            eq(users.isGuest, true),
            isNull(users.deletedAt),
            lte(users.createdAt, cutoff),
            cursor
              ? or(
                  gt(users.createdAt, cursor.createdAt),
                  and(eq(users.createdAt, cursor.createdAt), gt(users.id, cursor.id)),
                )
              : undefined,
          ))
          .orderBy(asc(users.createdAt), asc(users.id))
          .limit(SWEEP_BATCH_SIZE);
        if (batch.length === 0) break;

        for (const account of batch) {
          try {
            if (await this.deletion.expireGuestAccount(account.id, cutoff)) expiredCount += 1;
          } catch {
            this.logger.warn('An expired guest account could not be cleaned up and will be retried.');
          }
        }

        if (batch.length < SWEEP_BATCH_SIZE) break;
        const last = batch[batch.length - 1]!;
        cursor = { createdAt: last.createdAt, id: last.id };
      }

      if (expiredCount > 0) {
        this.logger.log(`Expired ${expiredCount} guest account${expiredCount === 1 ? '' : 's'} and cleaned up owned rooms.`);
      }
    } catch {
      this.logger.warn('Guest account expiry sweep could not finish and will retry.');
    } finally {
      this.running = false;
    }
  }
}
