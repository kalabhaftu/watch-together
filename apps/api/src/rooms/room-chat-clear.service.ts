import { ForbiddenException, Injectable } from '@nestjs/common';
import { and, asc, eq, exists, inArray, isNull } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { messageAttachments, profiles, roomMessagePins, roomMessageReactions, roomMessages } from '../database/schema.js';
import { roomMessagePlaybackTimes } from '../database/room-message-playback-times.schema.js';
import { lockRoomChatAccess } from './room-chat-permissions-access.js';
import { RoomEventHub } from './room-event-hub.js';

const BATCH_SIZE = 500;

@Injectable()
export class RoomChatClearService {
  constructor(private readonly database: DatabaseService, private readonly events: RoomEventHub,
    private readonly rateLimiter: AuthRateLimiter) {}

  async clear(roomId: string, userId: string, username: string | null) {
    await this.rateLimiter.consumeShared('room-chat-clear', userId, 5, 60_000);
    const result = await this.database.db.transaction(async (tx) => {
      const room = await lockRoomChatAccess(tx, roomId, userId, 'update');
      if (!room.canManage) throw new ForbiddenException('Only the room owner can clear chat.');
      const matchingAuthor = username === null ? undefined : exists(tx.select({ userId: profiles.userId }).from(profiles)
        .where(and(eq(profiles.userId, roomMessages.userId), eq(profiles.username, username))));
      const rows = await tx.select({ id: roomMessages.id }).from(roomMessages)
        .where(and(eq(roomMessages.roomId, roomId), isNull(roomMessages.deletedAt),
          matchingAuthor))
        .orderBy(asc(roomMessages.sequence)).limit(BATCH_SIZE + 1);
      const ids = rows.slice(0, BATCH_SIZE).map((row) => row.id);
      if (ids.length) {
        await tx.update(roomMessages).set({ content: '', deletedAt: new Date(), attachmentCount: 0 })
          .where(and(eq(roomMessages.roomId, roomId), inArray(roomMessages.id, ids), isNull(roomMessages.deletedAt)));
        await tx.update(messageAttachments).set({ status: 'cleanup_pending' }).where(and(
          eq(messageAttachments.roomId, roomId), inArray(messageAttachments.roomMessageId, ids),
          eq(messageAttachments.status, 'attached')));
        await tx.delete(roomMessagePins).where(and(eq(roomMessagePins.roomId, roomId), inArray(roomMessagePins.messageId, ids)));
        await tx.delete(roomMessageReactions).where(inArray(roomMessageReactions.messageId, ids));
        await tx.delete(roomMessagePlaybackTimes).where(inArray(roomMessagePlaybackTimes.messageId, ids));
      }
      return { deletedCount: ids.length, hasMore: rows.length > BATCH_SIZE };
    });
    if (result.deletedCount) {
      this.events.publishMessageMutation(roomId);
      this.events.publishMessageReactions(roomId);
    }
    return result;
  }
}
