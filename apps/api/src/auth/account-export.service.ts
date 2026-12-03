import { Injectable, PayloadTooLargeException, UnauthorizedException } from '@nestjs/common';
import { and, eq, gt, isNull } from 'drizzle-orm';
import {
  ACCOUNT_EXPORT_MAX_BYTES,
  ACCOUNT_EXPORT_MAX_RECORDS,
  countAccountExportRecords,
  type AccountExportResponse,
} from '../../../../packages/contracts/account-export.js';
import { DatabaseService } from '../database/database.service.js';
import { sessions } from '../database/schema.js';
import { hashOpaqueToken } from './crypto.js';
import type { AccountExportQueryExecutor } from './account-export-page.js';
import { AccountExportIdentityCollectorService } from './account-export-identity-collector.service.js';
import { AccountExportSessionsCollectorService } from './account-export-sessions-collector.service.js';
import { AccountExportPersonalCollectorService } from './account-export-personal-collector.service.js';
import { AccountExportNotificationsCollectorService } from './account-export-notifications-collector.service.js';
import { AccountExportSocialCollectorService } from './account-export-social-collector.service.js';
import { AccountExportRoomsCollectorService } from './account-export-rooms-collector.service.js';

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
  ) {}

  async create(sessionToken: string | null): Promise<AccountExportResponse> {
    const response = await this.database.db.transaction(async (query) => {
      const userId = await this.requireCurrentUserId(sessionToken, query);
      const [account, exportedSessions, social, rooms, personal, notifications] = await Promise.all([
        this.identity.collect(userId, query),
        this.sessionsCollector.collect(userId, query),
        this.socialCollector.collect(userId, query),
        this.roomsCollector.collect(userId, query),
        this.personalCollector.collect(userId, query),
        this.notificationsCollector.collect(userId, query),
      ]);

      return {
        formatVersion: 1 as const,
        exportedAt: new Date().toISOString(),
        account,
        sessions: exportedSessions,
        social,
        rooms,
        personal,
        notifications,
      };
    }, { isolationLevel: 'repeatable read', accessMode: 'read only' });

    if (countAccountExportRecords(response) > ACCOUNT_EXPORT_MAX_RECORDS) {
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
