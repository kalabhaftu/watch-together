import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import type { RoomMessageReportRequest, RoomMessageReportResponse } from '../../../../packages/contracts/room-message-reports.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { roomMessageReports, roomMessages } from '../database/schema.js';
import { lockRoomForPlayback } from './playback-room-access.js';
import { lockVisibleRoomUserPair } from './room-visible-user-pair.js';

@Injectable()
export class RoomMessageReportsService {
  constructor(private readonly database: DatabaseService, private readonly rate: AuthRateLimiter) {}

  async submit(
    roomId: string, messageId: string, reporterId: string, input: RoomMessageReportRequest,
  ): Promise<RoomMessageReportResponse> {
    await this.rate.consumeShared('room-message-report', reporterId, 20, 60_000);
    return this.database.db.transaction(async (tx) => {
      // Serialize against membership changes and message deletion before recording a report.
      await lockRoomForPlayback(tx, roomId, reporterId, 'share');
      const [message] = await tx.select({ userId: roomMessages.userId }).from(roomMessages)
        .where(and(eq(roomMessages.roomId, roomId), eq(roomMessages.id, messageId), isNull(roomMessages.deletedAt)))
        .for('share').limit(1);
      if (!message) throw new NotFoundException('Message not found.');
      if (message.userId === reporterId) throw new ForbiddenException('You cannot report your own message.');
      await lockVisibleRoomUserPair(tx, reporterId, message.userId);

      const [inserted] = await tx.insert(roomMessageReports).values({
        roomId, messageId, reporterId, reason: input.reason, details: input.details ?? null,
      }).onConflictDoNothing({ target: [roomMessageReports.reporterId, roomMessageReports.messageId] })
        .returning({ id: roomMessageReports.id, status: roomMessageReports.status });
      if (inserted) return inserted;

      // Preserve the original report and any review decision on repeated submissions.
      const [existing] = await tx.select({ id: roomMessageReports.id, status: roomMessageReports.status })
        .from(roomMessageReports)
        .where(and(eq(roomMessageReports.reporterId, reporterId), eq(roomMessageReports.messageId, messageId)))
        .limit(1);
      if (!existing) throw new NotFoundException('Report not found.');
      return existing;
    });
  }
}
