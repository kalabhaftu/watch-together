import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import type { RoomMessageReceipt } from '../../../../packages/contracts/room-message-reads.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { roomMembers, roomMessages, rooms } from '../database/schema.js';
import { markRoomMentionNotificationRead } from '../notifications/notification-writer.js';
import { roomMessageVisibleToUser } from './room-message-visibility.js';
import { RoomEventHub } from './room-event-hub.js';

async function lockMembership(query: Pick<ApplicationDatabase, 'select'>, roomId: string, userId: string, update: boolean) {
  const [room] = await query.select({ id: rooms.id }).from(rooms).where(eq(rooms.id, roomId)).for('share').limit(1);
  if (!room) throw new NotFoundException('Room not found.');
  const [member] = await query.select({ sequence: roomMembers.lastReadSequence, readAt: roomMembers.lastReadAt })
    .from(roomMembers).where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
    .for(update ? 'update' : 'share').limit(1);
  if (!member) throw new NotFoundException('Room not found.');
  return member;
}

@Injectable()
export class RoomMessageReadPositionsService {
  constructor(private readonly database: DatabaseService, private readonly limits: AuthRateLimiter, private readonly events: RoomEventHub) {}

  async mark(roomId: string, userId: string, messageId: string) {
    await this.limits.consumeShared('room-message-read', userId, 120, 60_000);
    const result = await this.database.db.transaction(async (tx) => {
      const member = await lockMembership(tx, roomId, userId, true);
      const [message] = await tx.select({ sequence: roomMessages.sequence }).from(roomMessages).where(and(
        eq(roomMessages.id, messageId), eq(roomMessages.roomId, roomId), isNull(roomMessages.deletedAt), roomMessageVisibleToUser(userId),
      )).limit(1);
      if (!message) throw new NotFoundException('Message not found.');
      const changed = message.sequence > member.sequence || (message.sequence === member.sequence && !member.readAt);
      if (changed) {
        await tx.update(roomMembers).set({ lastReadSequence: message.sequence, lastReadAt: new Date() })
          .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)));
      }
      const sequence = Math.max(member.sequence, message.sequence);
      // Background history reads must not dismiss mentions. Clear the grouped
      // notification only after an explicit read reaches the latest visible message.
      const [newer] = await tx.select({ id: roomMessages.id }).from(roomMessages).where(and(
        eq(roomMessages.roomId, roomId), gt(roomMessages.sequence, sequence), isNull(roomMessages.deletedAt),
        roomMessageVisibleToUser(userId),
      )).limit(1);
      if (!newer) await markRoomMentionNotificationRead(tx, userId, roomId);
      return { sequence, changed };
    });
    if (result.changed) this.events.publishMessageReads(roomId);
    return { sequence: result.sequence };
  }

  receipts(roomId: string, userId: string, ids: string[]): Promise<{ receipts: RoomMessageReceipt[] }> {
    return this.database.db.transaction(async (tx) => {
      await lockMembership(tx, roomId, userId, false);
      // Only authors can inspect counts. Readers who blocked the author, or were blocked,
      // are excluded. A membership cannot acknowledge messages from before it joined.
      // Keep these references qualified in the correlated subquery when Drizzle
      // renders the outer single-table selection.
      const messageRoom = sql`${roomMessages.roomId}`;
      const messageSequence = sql`${roomMessages.sequence}`;
      const receipts = await tx.select({ messageId: roomMessages.id, readCount: sql<number>`(
        SELECT count(*)::int FROM room_members reader
        INNER JOIN users reader_user ON reader_user.id = reader.user_id
        WHERE reader.room_id = ${messageRoom} AND reader.user_id <> ${userId}
          AND reader_user.deleted_at IS NULL AND reader.last_read_at IS NOT NULL
          AND reader.joined_sequence < ${messageSequence} AND reader.last_read_sequence >= ${messageSequence}
          AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE
            (b.blocker_id = ${userId} AND b.blocked_id = reader.user_id) OR
            (b.blocker_id = reader.user_id AND b.blocked_id = ${userId}))
      )` }).from(roomMessages).where(and(eq(roomMessages.roomId, roomId), eq(roomMessages.userId, userId),
        inArray(roomMessages.id, ids), isNull(roomMessages.deletedAt)));
      return { receipts };
    });
  }
}
