import { Injectable } from '@nestjs/common';
import { and, desc, eq, ne } from 'drizzle-orm';
import type { AccountExportV9Response } from '../../../../packages/contracts/account-export-security-notifications.js';
import { userNotificationPreferences, userNotifications } from '../database/schema.js';
import { collectAccountExportRows, type AccountExportQueryExecutor } from './account-export-page.js';

@Injectable()
export class AccountExportNotificationsCollectorService {
  async collect(
    userId: string,
    query: AccountExportQueryExecutor,
    includeScreenings: boolean,
    includeCalls = false,
    includeMedia = false,
    includeSecurity = false,
  ): Promise<AccountExportV9Response['notifications']> {
    const [preferenceRows, notificationRows] = await Promise.all([
      query
        .select({
          friendRequestsEnabled: userNotificationPreferences.friendRequestsEnabled,
          directMessagesEnabled: userNotificationPreferences.directMessagesEnabled,
          roomMentionsEnabled: userNotificationPreferences.roomMentionsEnabled,
          roomInvitationsEnabled: userNotificationPreferences.roomInvitationsEnabled,
          mediaProcessingEnabled: userNotificationPreferences.mediaProcessingEnabled,
          accountSecurityEnabled: userNotificationPreferences.accountSecurityEnabled,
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
            includeMedia ? undefined : ne(userNotifications.kind, 'media_processing_complete'),
            includeSecurity ? undefined : ne(userNotifications.kind, 'account_password_changed'),
            includeSecurity ? undefined : ne(userNotifications.kind, 'account_email_changed'),
            includeScreenings ? undefined : ne(userNotifications.kind, 'screening_reminder'),
          ))
          .orderBy(desc(userNotifications.updatedAt), desc(userNotifications.id))
          .limit(limit)
          .offset(offset),
        'notifications',
      ),
    ]);

    const preference = preferenceRows[0];
    const mediaProcessingEnabled = preference?.mediaProcessingEnabled ?? true;
    return {
      mediaProcessingEnabled,
      accountSecurityEnabled: preference?.accountSecurityEnabled ?? true,
      preferences: preference ? {
        friendRequestsEnabled: preference.friendRequestsEnabled,
        directMessagesEnabled: preference.directMessagesEnabled,
        roomMentionsEnabled: preference.roomMentionsEnabled,
        roomInvitationsEnabled: preference.roomInvitationsEnabled,
        updatedAt: preference.updatedAt.toISOString(),
      } : null,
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
