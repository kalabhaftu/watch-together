import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, gt, lt, sql } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { isUniqueViolation } from '../auth/database-errors.js';
import { DatabaseService } from '../database/database.service.js';
import { profiles, roomMembers, roomMessages, rooms } from '../database/schema.js';
import { markRoomMentionNotificationRead } from '../notifications/notification-writer.js';
import { MAX_ROOM_MESSAGE_LENGTH } from '../../../../packages/contracts/room-messages.js';
import { RoomEventHub } from './room-event-hub.js';
import { notifyRoomMentions } from './room-mentions.js';

const ROOM_MESSAGE_POSTS_PER_USER_PER_MINUTE = 30;

export type RoomMessageView = {
  id: string;
  roomId: string;
  sequence: number;
  sender: { userId: string; username: string; displayName: string };
  content: string;
  createdAt: Date;
};

export type RoomMessagePage = { messages: RoomMessageView[]; nextCursor: string | null; latestCursor: string };
export type RoomMessagePageInput = { cursor?: string; after?: string; limit: number };

type MessageCursor = { roomId: string; sequence: number };

const ROOM_MESSAGE_CLIENT_ID_UNIQUE = 'room_messages_room_user_client_message_id_unique';

function encodeMessageCursor(roomId: string, sequence: number): string {
  return Buffer.from(JSON.stringify({ roomId, sequence }), 'utf8').toString('base64url');
}

function encodeStartMessageCursor(roomId: string): string {
  return encodeMessageCursor(roomId, 0);
}

function decodeMessageCursor(value: string, roomId: string, allowStart = false): MessageCursor {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(value)) {
    throw new BadRequestException('Message cursor is invalid.');
  }

  try {
    const decoded = Buffer.from(value, 'base64url');
    if (decoded.toString('base64url') !== value) throw new Error('non-canonical cursor');
    const parsed: unknown = JSON.parse(decoded.toString('utf8'));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('invalid cursor');
    const cursor = parsed as { roomId?: unknown; sequence?: unknown };
    if (
      typeof cursor.roomId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cursor.roomId) ||
      cursor.roomId.toLowerCase() !== roomId ||
      typeof cursor.sequence !== 'number' ||
      !Number.isSafeInteger(cursor.sequence) ||
      cursor.sequence < 0 ||
      (!allowStart && cursor.sequence === 0)
    ) {
      throw new Error('invalid cursor sequence');
    }
    return { roomId: cursor.roomId.toLowerCase(), sequence: cursor.sequence };
  } catch {
    throw new BadRequestException('Message cursor is invalid.');
  }
}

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

  async listMessages(roomId: string, userId: string, input: RoomMessagePageInput): Promise<RoomMessagePage> {
    if (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > 50) {
      throw new BadRequestException('limit must be an integer from 1 to 50.');
    }
    if (input.cursor !== undefined && input.after !== undefined) {
      throw new BadRequestException('Use either cursor or after, not both.');
    }
    const isAfterPage = input.after !== undefined;
    const cursorValue = isAfterPage ? input.after : input.cursor;
    const cursor = cursorValue === undefined ? undefined : decodeMessageCursor(cursorValue, roomId, isAfterPage);

    return this.database.db.transaction(async (tx) => {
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

      await markRoomMentionNotificationRead(tx, userId, roomId);

      const [latest] = await tx
        .select({ sequence: roomMessages.sequence })
        .from(roomMessages)
        .where(eq(roomMessages.roomId, roomId))
        .orderBy(desc(roomMessages.sequence))
        .limit(1);
      const latestCursor = latest
        ? encodeMessageCursor(roomId, latest.sequence)
        : encodeStartMessageCursor(roomId);

      const predicates = [
        eq(roomMessages.roomId, roomId),
        sql`NOT EXISTS (
          SELECT 1 FROM user_blocks hidden_pair
          WHERE (hidden_pair.blocker_id = ${userId} AND hidden_pair.blocked_id = ${roomMessages.userId})
             OR (hidden_pair.blocker_id = ${roomMessages.userId} AND hidden_pair.blocked_id = ${userId})
        )`,
      ];
      if (cursor !== undefined && !(isAfterPage && cursor.sequence === 0)) {
        predicates.push(isAfterPage
          ? gt(roomMessages.sequence, cursor.sequence)
          : lt(roomMessages.sequence, cursor.sequence));
      }
      const rows = await tx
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
        .where(and(...predicates))
        .orderBy(isAfterPage ? asc(roomMessages.sequence) : desc(roomMessages.sequence))
        .limit(input.limit + 1);

      const hasMore = rows.length > input.limit;
      const pageRows = hasMore ? rows.slice(0, input.limit) : rows;
      const messages = pageRows as RoomMessageView[];
      const lastRow = pageRows.at(-1);
      return {
        messages,
        nextCursor: hasMore && lastRow ? encodeMessageCursor(roomId, lastRow.sequence) : null,
        latestCursor,
      };
    });
  }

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
