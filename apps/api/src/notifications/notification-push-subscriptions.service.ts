import { BadRequestException, HttpException, HttpStatus, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { and, eq, lte, sql } from 'drizzle-orm';
import type { NotificationPushSubscription } from '../../../../packages/contracts/notification-push.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { notificationPushSubscriptions, users } from '../database/schema.js';
import { NotificationPushConfigService } from './notification-push-config.js';

const MAX_SUBSCRIPTIONS_PER_USER = 10;

@Injectable()
export class NotificationPushSubscriptionsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly config: NotificationPushConfigService,
  ) {}

  async isRegistered(userId: string, endpoint: string): Promise<{ registered: boolean }> {
    await this.rateLimiter.consumeShared('notification-push-status', userId, 120, 60 * 60_000);
    const [subscription] = await this.database.db
      .select({ id: notificationPushSubscriptions.id })
      .from(notificationPushSubscriptions)
      .where(and(
        eq(notificationPushSubscriptions.userId, userId),
        eq(notificationPushSubscriptions.endpointHash, hashPushEndpoint(endpoint)),
      ))
      .limit(1);
    return { registered: Boolean(subscription) };
  }

  async save(userId: string, subscription: NotificationPushSubscription): Promise<{ saved: true }> {
    if (!this.config.getVapidDetails()) {
      throw new ServiceUnavailableException('Web Push is not configured.');
    }
    await this.rateLimiter.consumeShared('notification-push-save', userId, 20, 60 * 60_000);
    const now = new Date();
    const endpointHash = hashPushEndpoint(subscription.endpoint);
    const expirationTime = subscription.expirationTime === null ? null : new Date(subscription.expirationTime);
    if (expirationTime && !Number.isFinite(expirationTime.getTime())) {
      throw new BadRequestException('The push subscription is invalid.');
    }

    await this.database.db.transaction(async (tx) => {
      const [account] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!account || account.deletedAt) throw new NotFoundException('Account not found.');
      await tx
        .delete(notificationPushSubscriptions)
        .where(and(
          eq(notificationPushSubscriptions.userId, userId),
          lte(notificationPushSubscriptions.expirationTime, now),
        ));
      const [existing] = await tx
        .select({
          id: notificationPushSubscriptions.id,
          userId: notificationPushSubscriptions.userId,
          endpoint: notificationPushSubscriptions.endpoint,
        })
        .from(notificationPushSubscriptions)
        .where(eq(notificationPushSubscriptions.endpointHash, endpointHash))
        .limit(1);
      if (existing && existing.endpoint !== subscription.endpoint) {
        throw new ServiceUnavailableException('The push subscription could not be stored.');
      }
      const [count] = await tx
        .select({ count: sql<string>`count(*)::text` })
        .from(notificationPushSubscriptions)
        .where(eq(notificationPushSubscriptions.userId, userId));
      if (!existing || existing.userId !== userId) {
        if (Number(count?.count ?? 0) >= MAX_SUBSCRIPTIONS_PER_USER) {
          throw new HttpException('This account has reached its browser notification limit.', HttpStatus.TOO_MANY_REQUESTS);
        }
      }

      await tx
        .insert(notificationPushSubscriptions)
        .values({
          userId,
          endpoint: subscription.endpoint,
          endpointHash,
          p256dh: subscription.keys.p256dh,
          authSecret: subscription.keys.auth,
          expirationTime,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: notificationPushSubscriptions.endpointHash,
          set: {
            userId,
            p256dh: subscription.keys.p256dh,
            authSecret: subscription.keys.auth,
            expirationTime,
            updatedAt: now,
          },
        });
    });
    return { saved: true };
  }

  async remove(userId: string, endpoint: string): Promise<{ removed: true }> {
    await this.rateLimiter.consumeShared('notification-push-remove', userId, 30, 60 * 60_000);
    await this.database.db.transaction(async (tx) => {
      const [account] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!account || account.deletedAt) throw new NotFoundException('Account not found.');
      await tx
        .delete(notificationPushSubscriptions)
        .where(and(
          eq(notificationPushSubscriptions.userId, userId),
          eq(notificationPushSubscriptions.endpoint, endpoint),
        ));
    });
    return { removed: true };
  }
}

function hashPushEndpoint(endpoint: string): string {
  return createHash('sha256').update(endpoint).digest('hex');
}
