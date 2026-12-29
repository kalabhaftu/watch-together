import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { roomMembers, roomMessageReactions, roomMessages, rooms } from '../database/schema.js';
import type { RoomReactionEmoji } from './room-reaction-validation.js';
import { isMessageReactionEmoji } from '../../../../packages/contracts/message-reaction-emoji.js';
import { MAX_ROOM_REACTION_TYPES } from '../../../../packages/contracts/room-reactions.js';
import { RoomEventHub } from './room-event-hub.js';

const REACTION_WRITES_PER_USER_PER_MINUTE = 60;

type ReactionGroup = {
  messageId: string;
  reactions: Array<{ emoji: string; count: number; reactedByMe: boolean }>;
};

@Injectable()
export class RoomReactionsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly events: RoomEventHub,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async listMessageReactions(roomId: string, userId: string, messageIds: string[], extended = false): Promise<ReactionGroup[]> {
    if (messageIds.length < 1 || messageIds.length > 50 || new Set(messageIds).size !== messageIds.length) {
      throw new BadRequestException('Choose 1 to 50 unique message identifiers.');
    }

    return this.database.db.transaction(async (tx) => {
      await this.requireRoomMember(tx, roomId, userId);

      const rows = await tx
        .select({
          messageId: roomMessageReactions.messageId,
          emoji: roomMessageReactions.emoji,
          count: sql<number>`count(*)::int`,
          reactedByMe: sql<boolean>`bool_or(${roomMessageReactions.userId} = ${userId})`,
        })
        .from(roomMessageReactions)
        .innerJoin(roomMessages, eq(roomMessages.id, roomMessageReactions.messageId))
        .where(and(
          eq(roomMessages.roomId, roomId),
          isNull(roomMessages.deletedAt),
          inArray(roomMessageReactions.messageId, messageIds),
          sql`EXISTS (
            SELECT 1 FROM room_members current_reactor
            WHERE current_reactor.room_id = ${roomId}
              AND current_reactor.user_id = ${roomMessageReactions.userId}
          )`,
          sql`NOT EXISTS (
            SELECT 1 FROM user_blocks hidden_author_pair
            WHERE (hidden_author_pair.blocker_id = ${userId} AND hidden_author_pair.blocked_id = ${roomMessages.userId})
               OR (hidden_author_pair.blocker_id = ${roomMessages.userId} AND hidden_author_pair.blocked_id = ${userId})
          )`,
          sql`NOT EXISTS (
            SELECT 1 FROM user_blocks hidden_reactor_pair
            WHERE (hidden_reactor_pair.blocker_id = ${userId} AND hidden_reactor_pair.blocked_id = ${roomMessageReactions.userId})
               OR (hidden_reactor_pair.blocker_id = ${roomMessageReactions.userId} AND hidden_reactor_pair.blocked_id = ${userId})
          )`,
        ))
        .groupBy(roomMessageReactions.messageId, roomMessageReactions.emoji)
        .orderBy(asc(roomMessageReactions.messageId), asc(roomMessageReactions.emoji));

      const groups = new Map<string, ReactionGroup>(
        messageIds.map((messageId) => [messageId, { messageId, reactions: [] }]),
      );
      for (const row of rows) {
        if (!extended && !isMessageReactionEmoji(row.emoji)) continue;
        groups.get(row.messageId)?.reactions.push({
          emoji: row.emoji,
          count: row.count,
          reactedByMe: row.reactedByMe,
        });
      }
      return messageIds.map((messageId) => groups.get(messageId)!);
    });
  }

  async setMessageReaction(
    roomId: string,
    messageId: string,
    userId: string,
    emoji: RoomReactionEmoji,
    active: boolean,
  ): Promise<{ messageId: string; emoji: string; active: boolean }> {
    await this.rateLimiter.consumeShared('room-message-reaction', userId, REACTION_WRITES_PER_USER_PER_MINUTE, 60_000);

    const changed = await this.database.db.transaction(async (tx) => {
      await this.requireRoomMember(tx, roomId, userId);

      const [visibleMessage] = await tx
        .select({ id: roomMessages.id })
        .from(roomMessages)
        .where(and(
          eq(roomMessages.id, messageId),
          eq(roomMessages.roomId, roomId),
          isNull(roomMessages.deletedAt),
          sql`NOT EXISTS (
            SELECT 1 FROM user_blocks hidden_author_pair
            WHERE (hidden_author_pair.blocker_id = ${userId} AND hidden_author_pair.blocked_id = ${roomMessages.userId})
               OR (hidden_author_pair.blocker_id = ${roomMessages.userId} AND hidden_author_pair.blocked_id = ${userId})
          )`,
        ))
        .limit(1).for('update');
      if (!visibleMessage) throw new NotFoundException('Message not found.');

      if (active) {
        const existing = await tx.selectDistinct({ emoji: roomMessageReactions.emoji })
          .from(roomMessageReactions).where(eq(roomMessageReactions.messageId, messageId));
        if (existing.length >= MAX_ROOM_REACTION_TYPES && !existing.some((row) => row.emoji === emoji)) {
          throw new BadRequestException('This message has reached its reaction variety limit.');
        }
        const inserted = await tx
          .insert(roomMessageReactions)
          .values({ messageId, userId, emoji })
          .onConflictDoNothing({
            target: [roomMessageReactions.messageId, roomMessageReactions.userId, roomMessageReactions.emoji],
          })
          .returning({ messageId: roomMessageReactions.messageId });
        return inserted.length > 0;
      }

      const deleted = await tx
        .delete(roomMessageReactions)
        .where(and(
          eq(roomMessageReactions.messageId, messageId),
          eq(roomMessageReactions.userId, userId),
          eq(roomMessageReactions.emoji, emoji),
        ))
        .returning({ messageId: roomMessageReactions.messageId });
      return deleted.length > 0;
    });

    if (changed) this.events.publishMessageReactions(roomId);
    return { messageId, emoji, active };
  }

  private async requireRoomMember(
    tx: Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0],
    roomId: string,
    userId: string,
  ): Promise<void> {
    const [room] = await tx
      .select({ id: rooms.id })
      .from(rooms)
      .where(eq(rooms.id, roomId))
      .for('share')
      .limit(1);
    if (!room) throw new NotFoundException('Room not found.');

    const [membership] = await tx
      .select({ userId: roomMembers.userId })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
      .limit(1);
    if (!membership) throw new NotFoundException('Room not found.');
  }
}
