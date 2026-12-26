import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, gt } from 'drizzle-orm';
import type { EscalationDecision, ReportEscalationPage, ReportEscalationResult } from '../../../../packages/contracts/room-report-escalations.js';
import { DatabaseService } from '../database/database.service.js';
import { roomMessageReports, roomReportEscalations } from '../database/schema.js';
import { AdminAccessService } from './admin-access.service.js';

@Injectable()
export class AdminReportEscalationService {
  constructor(private readonly database: DatabaseService, private readonly access: AdminAccessService) {}

  async list(userId: string, input: { limit: number; cursor: string | null }): Promise<ReportEscalationPage> {
    this.access.assertAllowedId(userId);
    return this.database.db.transaction(async (tx) => {
      await this.access.lockEligibleAccount(tx, userId);
      const conditions = [eq(roomReportEscalations.status, 'open')];
      if (input.cursor) conditions.push(gt(roomReportEscalations.reportId, input.cursor));
      const rows = await tx.select({
        reportId: roomReportEscalations.reportId, roomId: roomMessageReports.roomId, reason: roomMessageReports.reason,
        note: roomReportEscalations.note, createdAt: roomReportEscalations.createdAt,
      }).from(roomReportEscalations).innerJoin(roomMessageReports, eq(roomMessageReports.id, roomReportEscalations.reportId))
        .where(and(...conditions)).orderBy(asc(roomReportEscalations.reportId)).limit(input.limit + 1);
      const hasMore = rows.length > input.limit;
      const page = hasMore ? rows.slice(0, input.limit) : rows;
      return {
        items: page.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
        nextCursor: hasMore ? page.at(-1)?.reportId ?? null : null,
      };
    });
  }

  async review(userId: string, reportId: string, status: EscalationDecision): Promise<ReportEscalationResult> {
    this.access.assertAllowedId(userId);
    return this.database.db.transaction(async (tx) => {
      await this.access.lockEligibleAccount(tx, userId);
      const [row] = await tx.select({ status: roomReportEscalations.status }).from(roomReportEscalations)
        .where(eq(roomReportEscalations.reportId, reportId)).for('update').limit(1);
      if (!row) throw new NotFoundException('Escalation not found.');
      if (row.status === status) return { reportId, status };
      if (row.status !== 'open') throw new ConflictException('This escalation was already reviewed.');
      await tx.update(roomReportEscalations).set({ status, reviewedAt: new Date(), reviewedBy: userId })
        .where(eq(roomReportEscalations.reportId, reportId));
      return { reportId, status };
    });
  }
}
