import { Injectable, PayloadTooLargeException, UnauthorizedException } from '@nestjs/common';
import { and, eq, gt, isNull } from 'drizzle-orm';
import {
  ACCOUNT_EXPORT_MAX_BYTES,
  ACCOUNT_EXPORT_MAX_RECORDS,
  countAccountExportRecords,
  type AccountExportResponse,
} from '../../../../packages/contracts/account-export.js';
import type { AccountExportV3Response } from '../../../../packages/contracts/account-export-screenings.js';
import type { AccountExportV4Response } from '../../../../packages/contracts/account-export-direct-reactions.js';
import type { AccountExportV5Response } from '../../../../packages/contracts/account-export-room-reports.js';
import type { AccountExportV9Response } from '../../../../packages/contracts/account-export-security-notifications.js';
import type { AccountExportV10Response } from '../../../../packages/contracts/account-export-discovery-privacy.js';
import type { AccountExportV8Response } from '../../../../packages/contracts/account-export-media-notifications.js';
import type { AccountExportV7Response } from '../../../../packages/contracts/account-export-direct-calls.js';
import type { AccountExportV6Response } from '../../../../packages/contracts/account-export-report-escalations.js';
import { DatabaseService } from '../database/database.service.js';
import { sessions } from '../database/schema.js';
import { hashOpaqueToken } from './crypto.js';
import type { AccountExportQueryExecutor } from './account-export-page.js';
import { AccountExportIdentityCollectorService } from './account-export-identity-collector.service.js';
import { AccountExportSessionsCollectorService } from './account-export-sessions-collector.service.js';
import { AccountExportPersonalCollectorService } from './account-export-personal-collector.service.js';
import { AccountExportNotificationsCollectorService } from './account-export-notifications-collector.service.js';
import { AccountExportScreeningsCollectorService } from './account-export-screenings-collector.service.js';
import { AccountExportSocialCollectorService } from './account-export-social-collector.service.js';
import { AccountExportRoomsCollectorService } from './account-export-rooms-collector.service.js';
import { AccountExportDirectCallsCollectorService } from './account-export-direct-calls-collector.service.js';
import { AccountExportDirectReactionsCollectorService } from './account-export-direct-reactions-collector.service.js';
import { AccountExportRoomReportsCollectorService } from './account-export-room-reports-collector.service.js';
import { AccountExportReportEscalationsCollectorService } from './account-export-report-escalations-collector.service.js';

@Injectable()
export class AccountExportService {
  constructor(
    private readonly database: DatabaseService,
    private readonly identity: AccountExportIdentityCollectorService,
    private readonly sessionsCollector: AccountExportSessionsCollectorService,
    private readonly socialCollector: AccountExportSocialCollectorService,
    private readonly roomsCollector: AccountExportRoomsCollectorService,
    private readonly personalCollector: AccountExportPersonalCollectorService,
    private readonly notificationsCollector: AccountExportNotificationsCollectorService,
    private readonly screeningsCollector: AccountExportScreeningsCollectorService,
    private readonly directCalls: AccountExportDirectCallsCollectorService,
    private readonly directReactions: AccountExportDirectReactionsCollectorService,
    private readonly roomReports: AccountExportRoomReportsCollectorService,
    private readonly reportEscalations: AccountExportReportEscalationsCollectorService,
  ) {}

  create(sessionToken: string | null): Promise<AccountExportResponse>;
  create(sessionToken: string | null, version: 3): Promise<AccountExportV3Response>;
  create(sessionToken: string | null, version: 4): Promise<AccountExportV4Response>;
  create(sessionToken: string | null, version: 5): Promise<AccountExportV5Response>;
  create(sessionToken: string | null, version: 6): Promise<AccountExportV6Response>;
  create(sessionToken: string | null, version: 7): Promise<AccountExportV7Response>;
  create(sessionToken: string | null, version: 8): Promise<AccountExportV8Response>;
  create(sessionToken: string | null, version: 9): Promise<AccountExportV9Response>;
  create(sessionToken: string | null, version: 10): Promise<AccountExportV10Response>;
  async create(sessionToken: string | null, version: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 = 2): Promise<AccountExportResponse | AccountExportV3Response | AccountExportV4Response | AccountExportV5Response | AccountExportV6Response | AccountExportV7Response | AccountExportV8Response | AccountExportV9Response | AccountExportV10Response> {
    const response = await this.database.db.transaction(async (query) => {
      const userId = await this.requireCurrentUserId(sessionToken, query);
      // A transaction uses one pg connection. Collect sequentially on that connection.
      const account = await this.identity.collect(userId, query);
      const findableByUsername = version === 10 ? await this.identity.discoveryPrivacy(userId, query) : null;
      const exportedSessions = await this.sessionsCollector.collect(userId, query);
      const social = await this.socialCollector.collect(userId, query);
      const rooms = await this.roomsCollector.collect(userId, query);
      const personal = await this.personalCollector.collect(userId, query);
      const allNotifications = await this.notificationsCollector.collect(userId, query, version >= 3, version >= 7, version >= 8, version >= 9);
      const screenings = version >= 3 ? await this.screeningsCollector.collect(userId, query) : [];
      const directMessageReactions = version >= 4 ? await this.directReactions.collect(userId, query) : [];
      const messageReports = version >= 5 ? await this.roomReports.collect(userId, query) : [];
      const reportEscalations = version >= 6 ? await this.reportEscalations.collect(userId, query) : [];
      const directCalls = version >= 7 ? await this.directCalls.collect(userId, query) : [];

      const base = {
        exportedAt: new Date().toISOString(),
        account,
        sessions: exportedSessions,
        social,
        rooms,
        personal,
      };
      const mediaNotifications = {
        preferences: allNotifications.preferences,
        mediaProcessingEnabled: allNotifications.mediaProcessingEnabled,
        records: allNotifications.records.filter(
          (record): record is AccountExportV8Response['notifications']['records'][number] =>
            record.kind !== 'account_password_changed' && record.kind !== 'account_email_changed',
        ),
      };
      const previousNotifications = {
        preferences: allNotifications.preferences,
        records: mediaNotifications.records.filter(
          (record): record is AccountExportV7Response['notifications']['records'][number] => record.kind !== 'media_processing_complete',
        ),
      };
      const notifications = {
        preferences: previousNotifications.preferences,
        records: previousNotifications.records.filter(
          (record): record is AccountExportV6Response['notifications']['records'][number] => record.kind !== 'missed_call',
        ),
      };
      if (version === 10) {
        if (findableByUsername === null) throw new Error('Discovery privacy was not collected.');
        return { ...base, formatVersion: 10 as const,
          account: { ...account, profile: { ...account.profile, findableByUsername } },
          screenings, notifications: allNotifications,
          rooms: { ...rooms, messageReports, reportEscalations }, social: { ...social, directMessageReactions, directCalls } };
      }
      if (version === 9) {
        return { ...base, formatVersion: 9 as const, screenings, notifications: allNotifications,
          rooms: { ...rooms, messageReports, reportEscalations }, social: { ...social, directMessageReactions, directCalls } };
      }
      if (version === 8) {
        return { ...base, formatVersion: 8 as const, screenings, notifications: mediaNotifications,
          rooms: { ...rooms, messageReports, reportEscalations }, social: { ...social, directMessageReactions, directCalls } };
      }
      if (version === 7) {
        return { ...base, formatVersion: 7 as const, screenings, notifications: previousNotifications,
          rooms: { ...rooms, messageReports, reportEscalations }, social: { ...social, directMessageReactions, directCalls } };
      }
      if (version === 6) {
        return { ...base, formatVersion: 6 as const, screenings, notifications,
          rooms: { ...rooms, messageReports, reportEscalations }, social: { ...social, directMessageReactions } };
      }
      if (version === 5) {
        return { ...base, formatVersion: 5 as const, screenings, notifications,
          rooms: { ...rooms, messageReports }, social: { ...social, directMessageReactions } };
      }
      if (version === 4) {
        return { ...base, formatVersion: 4 as const, screenings, notifications, social: { ...social, directMessageReactions } };
      }
      if (version === 3) return { ...base, formatVersion: 3 as const, screenings, notifications };
      return {
        ...base,
        formatVersion: 2 as const,
        notifications: {
          ...notifications,
          records: notifications.records.filter(
            (record): record is AccountExportResponse['notifications']['records'][number] =>
              record.kind !== 'screening_reminder',
          ),
        },
      };
    }, { isolationLevel: 'repeatable read', accessMode: 'read only' });

    const recordCount = countAccountExportRecords({
      ...response,
      formatVersion: 2,
      notifications: { ...response.notifications, records: [] },
    }) + response.notifications.records.length + ('screenings' in response ? response.screenings.length : 0) +
      (response.formatVersion >= 4 && 'directMessageReactions' in response.social ? response.social.directMessageReactions.length : 0) +
      ('messageReports' in response.rooms ? response.rooms.messageReports.length : 0) +
      ('reportEscalations' in response.rooms ? response.rooms.reportEscalations.length : 0) +
      ('directCalls' in response.social ? response.social.directCalls.length : 0);
    if (recordCount > ACCOUNT_EXPORT_MAX_RECORDS) {
      throw new PayloadTooLargeException('The account export exceeds the total record limit. No export file was created.');
    }

    const serialized = JSON.stringify(response);
    if (Buffer.byteLength(serialized, 'utf8') > ACCOUNT_EXPORT_MAX_BYTES) {
      throw new PayloadTooLargeException('The account export exceeds the 12 MiB file limit. No export file was created.');
    }
    return response;
  }

  private async requireCurrentUserId(
    sessionToken: string | null,
    query: AccountExportQueryExecutor,
  ): Promise<string> {
    if (!sessionToken) throw new UnauthorizedException('Authentication required.');

    let tokenHash: string;
    try {
      tokenHash = hashOpaqueToken(sessionToken);
    } catch {
      throw new UnauthorizedException('Authentication required.');
    }

    const [session] = await query
      .select({ userId: sessions.userId })
      .from(sessions)
      .where(and(
        eq(sessions.tokenHash, tokenHash),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date()),
      ))
      .limit(1);

    if (!session) throw new UnauthorizedException('Authentication required.');
    return session.userId;
  }
}
