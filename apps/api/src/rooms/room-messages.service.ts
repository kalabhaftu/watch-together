import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, lt, sql } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { isUniqueViolation } from '../auth/database-errors.js';
import { DatabaseService } from '../database/database.service.js';
import { profiles, roomMembers, roomMessages, rooms } from '../database/schema.js';
import { MAX_ROOM_MESSAGE_LENGTH } from '../../../../packages/contracts/room-messages.js';
import type { RoomMessageView } from './room-message-types.js';
import { RoomEventHub } from './room-event-hub.js';
import { notifyRoomMentions } from './room-mentions.js';

const ROOM_MESSAGE_POSTS_PER_USER_PER_MINUTE = 30;

const ROOM_MESSAGE_CLIENT_ID_UNIQUE = 'room_messages_room_user_client_message_id_unique';

function validateMessageContent(content: string): void {
  const characterCount = Array.from(content).length;
  if (
    !content.trim() ||
    content.includes('\u0000') ||
    characterCount > MAX_ROOM_MESSAGE_LENGTH
  ) {
    throw new BadRequestException(`Message content must contain 1–${MAX_ROOM_MESSAGE_LENGTH} characters.`);
  }
}

@Injectable()
export class RoomMessagesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly events: RoomEventHub,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async postMessage(
    roomId: string,
    userId: string,
    content: string,
    clientMessageId?: string,
  ): Promise<RoomMessageView> {
    validateMessageContent(content);
    this.rateLimiter.consume('room-message-post', userId, ROOM_MESSAGE_POSTS_PER_USER_PER_MINUTE, 60_000);

    const [precheckedMembership] = await this.database.db
      .select({ userId: roomMembers.userId })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
      .limit(1);
    if (!precheckedMembership) throw new NotFoundException('Room not found.');

    let message: RoomMessageView;
    let created = false;
    try {
      const result = await this.database.db.transaction(async (tx) => {
        // Locking the room first preserves the order used by join/leave and serializes message sequence allocation.
        const [room] = await tx
          .select({ id: rooms.id })
          .from(rooms)
          .where(eq(rooms.id, roomId))
          .for('update')
          .limit(1);
        if (!room) throw new NotFoundException('Room not found.');

        const [membership] = await tx
          .select({ userId: roomMembers.userId })
          .from(roomMembers)
          .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
          .limit(1);
        if (!membership) throw new NotFoundException('Room not found.');

        if (clientMessageId !== undefined) {
          const [existing] = await tx
            .select({
              id: roomMessages.id,
              roomId: roomMessages.roomId,
              sequence: roomMessages.sequence,
              content: roomMessages.content,
              createdAt: roomMessages.createdAt,
              sender: {
                userId: profiles.userId,
                username: profiles.username,
                displayName: profiles.displayName,
              },
            })
            .from(roomMessages)
            .innerJoin(profiles, eq(profiles.userId, roomMessages.userId))
            .where(and(
              eq(roomMessages.roomId, roomId),
              eq(roomMessages.userId, userId),
              eq(roomMessages.clientMessageId, clientMessageId),
            ))
            .limit(1);
          if (existing) {
            if (existing.content !== content) {
              throw new ConflictException({
                code: 'ROOM_MESSAGE_IDEMPOTENCY_CONFLICT',
                message: 'This client message ID was already used for different content.',
              });
            }
            return { message: existing, created: false };
          }
        }

        const [allocation] = await tx
          .update(rooms)
          .set({ messageSequence: sql`${rooms.messageSequence} + 1` })
          .where(and(eq(rooms.id, roomId), lt(rooms.messageSequence, Number.MAX_SAFE_INTEGER)))
          .returning({ sequence: rooms.messageSequence });
        if (!allocation) {
          throw new ConflictException({
            code: 'ROOM_MESSAGE_SEQUENCE_LIMIT_REACHED',
            message: 'This room has reached its message limit.',
          });
        }

        const createdAt = new Date();
        const [row] = await tx
          .insert(roomMessages)
          .values({ roomId, userId, clientMessageId, sequence: allocation.sequence, content, createdAt })
          .returning({
            id: roomMessages.id,
            roomId: roomMessages.roomId,
            sequence: roomMessages.sequence,
            content: roomMessages.content,
            createdAt: roomMessages.createdAt,
          });
        if (!row) throw new Error('Message creation did not return a message');

        const [sender] = await tx
          .select({ userId: profiles.userId, username: profiles.username, displayName: profiles.displayName })
          .from(profiles)
          .where(eq(profiles.userId, userId))
          .limit(1);
        if (!sender) throw new NotFoundException('Room not found.');

        await notifyRoomMentions(tx, roomId, userId, content);

        return { message: { ...row, sender }, created: true };
      });
      message = result.message;
      created = result.created;
    } catch (error) {
      if (!clientMessageId || !isUniqueViolation(error, ROOM_MESSAGE_CLIENT_ID_UNIQUE)) throw error;

      // Recover from a unique-index race by loading the committed original under the same room-first lock order.
      message = await this.database.db.transaction(async (tx) => {
        const [room] = await tx
          .select({ id: rooms.id })
          .from(rooms)
          .where(eq(rooms.id, roomId))
          .for('update')
          .limit(1);
        if (!room) throw new NotFoundException('Room not found.');

        const [membership] = await tx
          .select({ userId: roomMembers.userId })
          .from(roomMembers)
          .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
          .limit(1);
        if (!membership) throw new NotFoundException('Room not found.');

        const [existing] = await tx
          .select({
            id: roomMessages.id,
            roomId: roomMessages.roomId,
            sequence: roomMessages.sequence,
            content: roomMessages.content,
            createdAt: roomMessages.createdAt,
            sender: {
              userId: profiles.userId,
              username: profiles.username,
              displayName: profiles.displayName,
            },
          })
          .from(roomMessages)
          .innerJoin(profiles, eq(profiles.userId, roomMessages.userId))
          .where(and(
            eq(roomMessages.roomId, roomId),
            eq(roomMessages.userId, userId),
            eq(roomMessages.clientMessageId, clientMessageId),
          ))
          .limit(1);
        if (!existing) throw error;
        if (existing.content !== content) {
          throw new ConflictException({
            code: 'ROOM_MESSAGE_IDEMPOTENCY_CONFLICT',
            message: 'This client message ID was already used for different content.',
          });
        }
        return existing;
      });
    }

    if (created) this.events.publishMessages(roomId, message.sequence);
    return message;
  }
}
