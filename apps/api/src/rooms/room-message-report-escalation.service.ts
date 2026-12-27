import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { ReportEscalationResult } from '../../../../packages/contracts/room-report-escalations.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { roomMessageReports, roomReportEscalations } from '../database/schema.js';
import { assertRoomReportOwner, lockRoomReportActor } from './room-message-report-owner-access.js';

@Injectable()
export class RoomMessageReportEscalationService {
  constructor(private readonly database: DatabaseService, private readonly rate: AuthRateLimiter) {}

  async escalate(roomId: string, ownerId: string, reportId: string, note: string): Promise<ReportEscalationResult> {
    await this.rate.consumeShared('room-report-escalation', ownerId, 20, 60_000);
    return this.database.db.transaction(async (tx) => {
      await assertRoomReportOwner(tx, roomId, ownerId);
      await lockRoomReportActor(tx, ownerId);
      const [report] = await tx.select({ status: roomMessageReports.status }).from(roomMessageReports)
        .where(and(eq(roomMessageReports.roomId, roomId), eq(roomMessageReports.id, reportId))).for('update').limit(1);
      if (!report) throw new NotFoundException('Report not found.');
      const [existing] = await tx.select({ reportId: roomReportEscalations.reportId, status: roomReportEscalations.status })
        .from(roomReportEscalations).where(eq(roomReportEscalations.reportId, reportId)).limit(1);
      if (existing) return existing;
      if (report.status !== 'open') throw new ConflictException('Only open reports can be escalated.');
      const [created] = await tx.insert(roomReportEscalations).values({ reportId, escalatedBy: ownerId, note })
        .returning({ reportId: roomReportEscalations.reportId, status: roomReportEscalations.status });
      if (!created) throw new ConflictException('The escalation could not be created.');
      return created;
    });
  }
}
