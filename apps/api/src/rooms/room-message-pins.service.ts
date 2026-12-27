import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, count, desc, eq, isNull } from 'drizzle-orm';
import { MAX_ROOM_MESSAGE_PINS, type RoomMessagePin } from '../../../../packages/contracts/room-message-pins.js';
import type { RoomMessage } from '../../../../packages/contracts/room-messages.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { profiles, roomMembers, roomMessagePins, roomMessages, rooms } from '../database/schema.js';
import { RoomEventHub } from './room-event-hub.js';
import { attachRoomMessageReplyPreviews } from './room-message-reply-previews.js';
import type { RoomMessageView } from './room-message-types.js';
import { roomMessageVisibleToUser } from './room-message-visibility.js';

type RoomMessagePinTransaction = Parameters<Parameters<ApplicationDatabase['transaction']>[0]>[0];
const ROOM_MESSAGE_PIN_MUTATIONS_PER_USER_PER_MINUTE = 30;

function toWireMessage(message: RoomMessageView): RoomMessage {
  return {
    ...message,
    createdAt: message.createdAt.toISOString(),
    editedAt: message.editedAt?.toISOString() ?? null,
    deletedAt: message.deletedAt?.toISOString() ?? null,
  };
}

@Injectable()
export class RoomMessagePinsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly events: RoomEventHub,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async listPins(roomId: string, userId: string): Promise<{ pins: RoomMessagePin[] }> {
    const pins = await this.database.db.transaction(async (tx) => {
      await this.lockRoomAndRequireMember(tx, roomId, userId, false);
      const rows = await tx
        .select({
          pinnedAt: roomMessagePins.pinnedAt,
          id: roomMessages.id,
          roomId: roomMessages.roomId,
          sequence: roomMessages.sequence,
          content: roomMessages.content,
          createdAt: roomMessages.createdAt,
          editedAt: roomMessages.editedAt,
          deletedAt: roomMessages.deletedAt,
          replyToMessageId: roomMessages.replyToMessageId,
          sender: {
            userId: profiles.userId,
            username: profiles.username,
            displayName: profiles.displayName,
          },
        })
        .from(roomMessagePins)
        .innerJoin(roomMessages, eq(roomMessages.id, roomMessagePins.messageId))
        .innerJoin(profiles, eq(profiles.userId, roomMessages.userId))
        .where(and(
          eq(roomMessagePins.roomId, roomId),
          eq(roomMessages.roomId, roomId),
          isNull(roomMessages.deletedAt),
          roomMessageVisibleToUser(userId),
        ))
        .orderBy(desc(roomMessagePins.pinnedAt), desc(roomMessages.sequence))
        .limit(MAX_ROOM_MESSAGE_PINS);

      const messages = await attachRoomMessageReplyPreviews(
        tx,
        userId,
        roomId,
        rows.map(({ pinnedAt: _pinnedAt, ...message }) => message),
      );
      return rows.flatMap((row, index) => {
        const message = messages[index];
        return message ? [{ message: toWireMessage(message), pinnedAt: row.pinnedAt.toISOString() }] : [];
      });
    });
    return { pins };
  }

  async pinMessage(roomId: string, userId: string, messageId: string): Promise<{ messageId: string; pinned: true }> {
    await this.rateLimiter.consumeShared('room-message-pin', userId, ROOM_MESSAGE_PIN_MUTATIONS_PER_USER_PER_MINUTE, 60_000);

    const result = await this.database.db.transaction(async (tx) => {
      await this.lockRoomAndRequireOwner(tx, roomId, userId);
      const [message] = await tx
        .select({ id: roomMessages.id })
        .from(roomMessages)
        .where(and(
          eq(roomMessages.id, messageId),
          eq(roomMessages.roomId, roomId),
          isNull(roomMessages.deletedAt),
          roomMessageVisibleToUser(userId),
        ))
        .limit(1);
      if (!message) throw new NotFoundException('Message not found.');

      const [existing] = await tx
        .select({ messageId: roomMessagePins.messageId })
        .from(roomMessagePins)
        .where(and(eq(roomMessagePins.roomId, roomId), eq(roomMessagePins.messageId, messageId)))
        .limit(1);
      if (existing) return { changed: false };

      const [total] = await tx
        .select({ value: count() })
        .from(roomMessagePins)
        .where(eq(roomMessagePins.roomId, roomId));
      if ((total?.value ?? 0) >= MAX_ROOM_MESSAGE_PINS) {
        throw new ConflictException({
          code: 'ROOM_MESSAGE_PIN_LIMIT_REACHED',
          message: `A room can have at most ${MAX_ROOM_MESSAGE_PINS} pinned messages.`,
        });
      }

      await tx.insert(roomMessagePins).values({ roomId, messageId, pinnedBy: userId });
      return { changed: true };
    });

    if (result.changed) this.events.publishMessageMutation(roomId);
    return { messageId, pinned: true };
  }

  async unpinMessage(roomId: string, userId: string, messageId: string): Promise<{ messageId: string; pinned: false }> {
    await this.rateLimiter.consumeShared('room-message-pin', userId, ROOM_MESSAGE_PIN_MUTATIONS_PER_USER_PER_MINUTE, 60_000);

    const result = await this.database.db.transaction(async (tx) => {
      await this.lockRoomAndRequireOwner(tx, roomId, userId);
      const [deleted] = await tx
        .delete(roomMessagePins)
        .where(and(eq(roomMessagePins.roomId, roomId), eq(roomMessagePins.messageId, messageId)))
        .returning({ messageId: roomMessagePins.messageId });
      return { changed: deleted !== undefined };
    });

    if (result.changed) this.events.publishMessageMutation(roomId);
    return { messageId, pinned: false };
  }

  private async lockRoomAndRequireMember(
    tx: RoomMessagePinTransaction,
    roomId: string,
    userId: string,
    forUpdate: boolean,
  ): Promise<{ ownerId: string; role: 'owner' | 'member' }> {
    const query = tx
      .select({ ownerId: rooms.ownerId })
      .from(rooms)
      .where(eq(rooms.id, roomId));
    const [room] = forUpdate ? await query.for('update').limit(1) : await query.for('share').limit(1);
    if (!room) throw new NotFoundException('Room not found.');

    const [membership] = await tx
      .select({ role: roomMembers.role })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
      .limit(1);
    if (!membership) throw new NotFoundException('Room not found.');
    return { ownerId: room.ownerId, role: membership.role };
  }

  private async lockRoomAndRequireOwner(
    tx: RoomMessagePinTransaction,
    roomId: string,
    userId: string,
  ): Promise<void> {
    const { ownerId, role } = await this.lockRoomAndRequireMember(tx, roomId, userId, true);
    if (ownerId !== userId || role !== 'owner') throw new NotFoundException('Room not found.');
  }
}
