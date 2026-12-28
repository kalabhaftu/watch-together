import { Injectable, UnauthorizedException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { UnifiedNotificationPreferences } from '../../../../packages/contracts/notification-unified-preferences.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { userNotificationPreferences, users } from '../database/schema.js';

const columns = {
  friendRequests: 'friendRequestsEnabled',
  directMessages: 'directMessagesEnabled',
  roomMentions: 'roomMentionsEnabled',
  roomInvitations: 'roomInvitationsEnabled',
  mediaProcessing: 'mediaProcessingEnabled',
  accountSecurity: 'accountSecurityEnabled',
} as const;

function serialize(row: typeof userNotificationPreferences.$inferSelect | undefined): UnifiedNotificationPreferences {
  return {
    friendRequests: row?.friendRequestsEnabled ?? true,
    directMessages: row?.directMessagesEnabled ?? true,
    roomMentions: row?.roomMentionsEnabled ?? true,
    roomInvitations: row?.roomInvitationsEnabled ?? true,
    mediaProcessing: row?.mediaProcessingEnabled ?? true,
    accountSecurity: row?.accountSecurityEnabled ?? true,
  };
}

@Injectable()
export class UnifiedNotificationPreferencesService {
  constructor(private readonly database: DatabaseService, private readonly rateLimiter: AuthRateLimiter) {}

  async read(userId: string) {
    const [row] = await this.database.db.select().from(userNotificationPreferences)
      .where(eq(userNotificationPreferences.userId, userId)).limit(1);
    return { preferences: serialize(row) };
  }

  async update(userId: string, changes: Partial<UnifiedNotificationPreferences>) {
    await this.rateLimiter.consumeShared('notification-unified-preferences-update', userId, 20, 60 * 60_000);
    const updates: Partial<Record<(typeof columns)[keyof typeof columns], boolean>> = {};
    for (const key of Object.keys(columns) as Array<keyof typeof columns>) {
      const value = changes[key];
      if (value !== undefined) updates[columns[key]] = value;
    }
    return this.database.db.transaction(async (tx) => {
      const [account] = await tx.select({ id: users.id, deletedAt: users.deletedAt }).from(users)
        .where(eq(users.id, userId)).for('update').limit(1);
      if (!account || account.deletedAt) throw new UnauthorizedException('Authentication required.');
      const updatedAt = new Date();
      const [row] = await tx.insert(userNotificationPreferences).values({ userId, ...updates, updatedAt })
        .onConflictDoUpdate({ target: userNotificationPreferences.userId, set: { ...updates, updatedAt } })
        .returning();
      if (!row) throw new Error('Notification preferences update did not return a row.');
      return { preferences: serialize(row) };
    });
  }
}
