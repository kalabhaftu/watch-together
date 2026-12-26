import { Injectable, PayloadTooLargeException } from '@nestjs/common';
import { asc, eq, or } from 'drizzle-orm';
import { ACCOUNT_EXPORT_MAX_RECORDS_PER_COLLECTION } from '../../../../packages/contracts/account-export.js';
import type { AccountExportReportEscalation } from '../../../../packages/contracts/account-export-report-escalations.js';
import { roomReportEscalations } from '../database/schema.js';
import { collectAccountExportRows, type AccountExportQueryExecutor } from './account-export-page.js';

@Injectable()
export class AccountExportReportEscalationsCollectorService {
  async collect(userId: string, query: AccountExportQueryExecutor): Promise<AccountExportReportEscalation[]> {
    const rows = await collectAccountExportRows(
      (offset, limit) => query.select({
        reportId: roomReportEscalations.reportId, escalatedBy: roomReportEscalations.escalatedBy,
        reviewedBy: roomReportEscalations.reviewedBy, note: roomReportEscalations.note, status: roomReportEscalations.status,
        createdAt: roomReportEscalations.createdAt, reviewedAt: roomReportEscalations.reviewedAt,
      }).from(roomReportEscalations).where(or(eq(roomReportEscalations.escalatedBy, userId), eq(roomReportEscalations.reviewedBy, userId)))
        .orderBy(asc(roomReportEscalations.reportId)).limit(limit).offset(offset),
      'report escalations',
    );
    const records: AccountExportReportEscalation[] = [];
    for (const row of rows) {
      if (row.escalatedBy === userId) records.push({ reportId: row.reportId, role: 'escalator', note: row.note, createdAt: row.createdAt.toISOString() });
      if (row.reviewedBy === userId && row.status !== 'open' && row.reviewedAt) {
        records.push({ reportId: row.reportId, role: 'reviewer', status: row.status, reviewedAt: row.reviewedAt.toISOString() });
      }
    }
    if (records.length > ACCOUNT_EXPORT_MAX_RECORDS_PER_COLLECTION) throw new PayloadTooLargeException('The report escalations collection is too large to export in one file.');
    return records;
  }
}
