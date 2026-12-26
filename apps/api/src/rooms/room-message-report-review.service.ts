import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, gt, isNull, sql } from 'drizzle-orm';
import type {
  RoomMessageReportDecision, RoomMessageReportReviewPage, RoomMessageReportReviewResult,
} from '../../../../packages/contracts/room-message-report-review.js';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { roomMembers, roomMessageReports, roomMessages, rooms, users } from '../database/schema.js';
import { roomMessageVisibleToUser } from './room-message-visibility.js';

@Injectable()
export class RoomMessageReportReviewService {
  constructor(private readonly database: DatabaseService) {}

  private async assertOwner(query: Pick<ApplicationDatabase, 'select'>, roomId: string, userId: string): Promise<void> {
    const [room] = await query.select({ ownerId: rooms.ownerId }).from(rooms)
      .where(eq(rooms.id, roomId)).for('share').limit(1);
    if (!room) throw new NotFoundException('Room not found.');
    const [member] = await query.select({ role: roomMembers.role }).from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId))).limit(1);
    if (!member) throw new NotFoundException('Room not found.');
    if (room.ownerId !== userId || member.role !== 'owner') throw new ForbiddenException('Only the room owner can review reports.');
  }

  async list(roomId: string, ownerId: string, input: { limit: number; cursor: string | null }): Promise<RoomMessageReportReviewPage> {
    return this.database.db.transaction(async (tx) => {
      await this.assertOwner(tx, roomId, ownerId);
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
      await this.assertOwner(tx, roomId, ownerId);
      // Account deletion locks the user before the room. Avoid waiting on that
      // lock while holding the room lock, including the reviewedBy foreign key.
      const [actor] = await tx.select({ id: users.id, deletedAt: users.deletedAt }).from(users)
        .where(eq(users.id, ownerId)).for('share', { skipLocked: true }).limit(1);
      if (!actor || actor.deletedAt) throw new ConflictException('The account is changing. Try again.');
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
