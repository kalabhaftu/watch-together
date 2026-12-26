import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, gt, isNull, sql } from 'drizzle-orm';
import type {
  RoomMessageReportDecision, RoomMessageReportReviewPage, RoomMessageReportReviewResult,
} from '../../../../packages/contracts/room-message-report-review.js';
import { DatabaseService } from '../database/database.service.js';
import { roomMessageReports, roomMessages } from '../database/schema.js';
import { roomMessageVisibleToUser } from './room-message-visibility.js';
import { assertRoomReportOwner, lockRoomReportActor } from './room-message-report-owner-access.js';

@Injectable()
export class RoomMessageReportReviewService {
  constructor(private readonly database: DatabaseService) {}

  async list(roomId: string, ownerId: string, input: { limit: number; cursor: string | null }): Promise<RoomMessageReportReviewPage> {
    return this.database.db.transaction(async (tx) => {
      await assertRoomReportOwner(tx, roomId, ownerId);
      const conditions = [eq(roomMessageReports.roomId, roomId), eq(roomMessageReports.status, 'open')];
      if (input.cursor) conditions.push(gt(roomMessageReports.id, input.cursor));
      const rows = await tx.select({
        id: roomMessageReports.id, messageId: roomMessageReports.messageId, reason: roomMessageReports.reason,
        details: roomMessageReports.details, createdAt: roomMessageReports.createdAt,
        messagePreview: sql<string | null>`left(${roomMessages.content}, 500)`,
      }).from(roomMessageReports).leftJoin(roomMessages, and(
        eq(roomMessages.roomId, roomMessageReports.roomId), eq(roomMessages.id, roomMessageReports.messageId),
        isNull(roomMessages.deletedAt), roomMessageVisibleToUser(ownerId),
      )).where(and(...conditions)).orderBy(asc(roomMessageReports.id)).limit(input.limit + 1);
      const hasMore = rows.length > input.limit;
      const page = hasMore ? rows.slice(0, input.limit) : rows;
      return {
        reports: page.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
        nextCursor: hasMore ? page.at(-1)?.id ?? null : null,
      };
    });
  }

  async review(roomId: string, ownerId: string, id: string, status: RoomMessageReportDecision): Promise<RoomMessageReportReviewResult> {
    return this.database.db.transaction(async (tx) => {
      await assertRoomReportOwner(tx, roomId, ownerId);
      await lockRoomReportActor(tx, ownerId);
      const [report] = await tx.select({ status: roomMessageReports.status }).from(roomMessageReports)
        .where(and(eq(roomMessageReports.roomId, roomId), eq(roomMessageReports.id, id))).for('update').limit(1);
      if (!report) throw new NotFoundException('Report not found.');
      if (report.status === status) return { id, status };
      if (report.status !== 'open') throw new ConflictException('This report has already been reviewed.');
      await tx.update(roomMessageReports).set({ status, reviewedAt: new Date(), reviewedBy: ownerId })
        .where(and(eq(roomMessageReports.roomId, roomId), eq(roomMessageReports.id, id)));
      return { id, status };
    });
  }
}
