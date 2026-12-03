import { Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import type { AccountExportResponse } from '../../../../packages/contracts/account-export.js';
import { userNotificationPreferences, userNotifications } from '../database/schema.js';
import { collectAccountExportRows, type AccountExportQueryExecutor } from './account-export-page.js';

@Injectable()
export class AccountExportNotificationsCollectorService {
  async collect(userId: string, query: AccountExportQueryExecutor): Promise<AccountExportResponse['notifications']> {
    const [preferenceRows, notificationRows] = await Promise.all([
      query
        .select({
          friendRequestsEnabled: userNotificationPreferences.friendRequestsEnabled,
          directMessagesEnabled: userNotificationPreferences.directMessagesEnabled,
          roomMentionsEnabled: userNotificationPreferences.roomMentionsEnabled,
          roomInvitationsEnabled: userNotificationPreferences.roomInvitationsEnabled,
          updatedAt: userNotificationPreferences.updatedAt,
        })
        .from(userNotificationPreferences)
        .where(eq(userNotificationPreferences.userId, userId))
        .limit(1),
      collectAccountExportRows(
        (offset, limit) => query
          .select({
            kind: userNotifications.kind,
            resourceId: userNotifications.resourceId,
            actorUserId: userNotifications.actorId,
            unreadCount: userNotifications.unreadCount,
            createdAt: userNotifications.createdAt,
            updatedAt: userNotifications.updatedAt,
            readAt: userNotifications.readAt,
          })
          .from(userNotifications)
          .where(eq(userNotifications.userId, userId))
          .orderBy(desc(userNotifications.updatedAt), desc(userNotifications.id))
          .limit(limit)
          .offset(offset),
        'notifications',
      ),
    ]);

    const preference = preferenceRows[0];
    return {
      preferences: preference ? { ...preference, updatedAt: preference.updatedAt.toISOString() } : null,
      records: notificationRows.map((row) => ({
        ...row,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        readAt: row.readAt?.toISOString() ?? null,
      })),
    };
  }
}
