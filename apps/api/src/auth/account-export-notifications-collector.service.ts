import { Injectable } from '@nestjs/common';
import { and, desc, eq, ne } from 'drizzle-orm';
import type { AccountExportV7Response } from '../../../../packages/contracts/account-export-direct-calls.js';
import { userNotificationPreferences, userNotifications } from '../database/schema.js';
import { collectAccountExportRows, type AccountExportQueryExecutor } from './account-export-page.js';

@Injectable()
export class AccountExportNotificationsCollectorService {
  async collect(
    userId: string,
    query: AccountExportQueryExecutor,
    includeScreenings: boolean,
    includeCalls = false,
  ): Promise<AccountExportV7Response['notifications']> {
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
          .where(and(
            eq(userNotifications.userId, userId),
            includeCalls ? undefined : ne(userNotifications.kind, 'missed_call'),
            includeScreenings ? undefined : ne(userNotifications.kind, 'screening_reminder'),
          ))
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
        kind: row.kind,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        readAt: row.readAt?.toISOString() ?? null,
      })),
    };
  }
}
