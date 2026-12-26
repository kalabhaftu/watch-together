import { Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import type { AccountExportRoomMessageReport } from '../../../../packages/contracts/account-export-room-reports.js';
import { roomMessageReports } from '../database/schema.js';
import { collectAccountExportRows, type AccountExportQueryExecutor } from './account-export-page.js';

@Injectable()
export class AccountExportRoomReportsCollectorService {
  async collect(userId: string, query: AccountExportQueryExecutor): Promise<AccountExportRoomMessageReport[]> {
    const rows = await collectAccountExportRows(
      (offset, limit) => query.select({
        id: roomMessageReports.id, roomId: roomMessageReports.roomId, messageId: roomMessageReports.messageId,
        reason: roomMessageReports.reason, details: roomMessageReports.details, status: roomMessageReports.status,
        createdAt: roomMessageReports.createdAt, reviewedAt: roomMessageReports.reviewedAt,
      }).from(roomMessageReports).where(eq(roomMessageReports.reporterId, userId))
        .orderBy(asc(roomMessageReports.createdAt), asc(roomMessageReports.id)).limit(limit).offset(offset),
      'room message reports',
    );
    return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString(), reviewedAt: row.reviewedAt?.toISOString() ?? null }));
  }
}
