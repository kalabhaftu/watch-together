import { Injectable, UnauthorizedException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { userNotificationPreferences, users } from '../database/schema.js';

type NotificationEvent = 'mediaProcessing' | 'accountSecurity';
const columns = {
  mediaProcessing: 'mediaProcessingEnabled',
  accountSecurity: 'accountSecurityEnabled',
} as const;

@Injectable()
export class NotificationEventPreferenceService {
  constructor(private readonly database: DatabaseService, private readonly rateLimiter: AuthRateLimiter) {}

  async get(userId: string, event: NotificationEvent) {
    const [row] = await this.database.db.select({ enabled: userNotificationPreferences[columns[event]] })
      .from(userNotificationPreferences).where(eq(userNotificationPreferences.userId, userId)).limit(1);
    return { enabled: row?.enabled ?? true };
  }

  async update(userId: string, event: NotificationEvent, enabled: boolean) {
    await this.rateLimiter.consumeShared('notification-event-preference-update', userId, 20, 60 * 60_000);
    const column = columns[event];
    await this.database.db.transaction(async (tx) => {
      const [account] = await tx.select({ id: users.id, deletedAt: users.deletedAt }).from(users)
        .where(eq(users.id, userId)).for('update').limit(1);
      if (!account || account.deletedAt) throw new UnauthorizedException('Authentication required.');
      const updatedAt = new Date();
      await tx.insert(userNotificationPreferences).values({ userId, [column]: enabled, updatedAt })
        .onConflictDoUpdate({ target: userNotificationPreferences.userId, set: { [column]: enabled, updatedAt } });
    });
    return this.get(userId, event);
  }
}
