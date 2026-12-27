import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, gt, inArray, isNull, lt, sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { profiles, roomMembers, roomMessages, rooms } from '../database/schema.js';
import { markRoomMentionNotificationRead } from '../notifications/notification-writer.js';
import type { RoomMessageSearchQuery } from '../../../../packages/contracts/room-message-search.js';
import type { RoomMessagePage, RoomMessagePageInput, RoomMessageSearchPage } from './room-message-types.js';
import { attachRoomMessageReplyPreviews } from './room-message-reply-previews.js';
import { roomMessageVisibleToUser } from './room-message-visibility.js';
import { roomMessagePlaybackTimes } from '../database/room-message-playback-times.schema.js';
import { readRoomMessagePlaybackTimeIds, type RoomMessagePlaybackTimeList } from '../../../../packages/contracts/room-message-playback-time.js';

type MessageCursor = { roomId: string; sequence: number };

function encodeMessageCursor(roomId: string, sequence: number): string {
  return Buffer.from(JSON.stringify({ roomId, sequence }), 'utf8').toString('base64url');
}

function encodeStartMessageCursor(roomId: string): string {
  return encodeMessageCursor(roomId, 0);
}

function searchQueryHash(query: string): string {
  return createHash('sha256').update(query, 'utf8').digest('hex');
}

function encodeMessageSearchCursor(roomId: string, query: string, sequence: number): string {
  return Buffer.from(JSON.stringify({ roomId, queryHash: searchQueryHash(query), sequence }), 'utf8').toString('base64url');
}

function decodeMessageSearchCursor(value: string, roomId: string, query: string): number {
  if (!/^[A-Za-z0-9_-]{1,256}$/.test(value)) {
    throw new BadRequestException('Message search cursor is invalid.');
  }

  try {
    const decoded = Buffer.from(value, 'base64url');
    if (decoded.toString('base64url') !== value) throw new Error('non-canonical cursor');
    const parsed: unknown = JSON.parse(decoded.toString('utf8'));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('invalid cursor');
    const cursor = parsed as { roomId?: unknown; queryHash?: unknown; sequence?: unknown };
    if (
      Object.keys(cursor).length !== 3 ||
      typeof cursor.roomId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cursor.roomId) ||
      cursor.roomId.toLowerCase() !== roomId.toLowerCase() ||
      cursor.queryHash !== searchQueryHash(query) ||
      typeof cursor.sequence !== 'number' ||
      !Number.isSafeInteger(cursor.sequence) ||
      cursor.sequence < 1
    ) {
      throw new Error('invalid search cursor');
    }
    return cursor.sequence;
  } catch {
    throw new BadRequestException('Message search cursor is invalid.');
  }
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

@Injectable()
export class RoomMessageReadService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async messagePlaybackTimes(roomId: string, userId: string, ids: string[]): Promise<RoomMessagePlaybackTimeList> {
    // Revalidate at the service boundary as well as at the HTTP boundary.
    const validIds = readRoomMessagePlaybackTimeIds(ids.join(','));
    if (!validIds) throw new BadRequestException('Message IDs must contain 1 to 50 unique UUIDs.');
    await this.rateLimiter.consumeShared('room-message-playback-times', userId, 120, 60_000);
    return this.database.db.transaction(async (tx) => {
      const [room] = await tx.select({ id: rooms.id }).from(rooms).where(eq(rooms.id, roomId)).for('share').limit(1);
      if (!room) throw new NotFoundException('Room not found.');
      const [member] = await tx.select({ userId: roomMembers.userId }).from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId))).limit(1);
      if (!member) throw new NotFoundException('Room not found.');
      const items = await tx.select({ messageId: roomMessagePlaybackTimes.messageId, positionMs: roomMessagePlaybackTimes.positionMs })
        .from(roomMessagePlaybackTimes).innerJoin(roomMessages, eq(roomMessages.id, roomMessagePlaybackTimes.messageId))
        .where(and(eq(roomMessages.roomId, roomId), inArray(roomMessages.id, validIds),
          isNull(roomMessages.deletedAt), roomMessageVisibleToUser(userId)))
        .orderBy(asc(roomMessages.sequence));
      return { items };
    });
  }

  async listMessages(roomId: string, userId: string, input: RoomMessagePageInput): Promise<RoomMessagePage> {
    if (input.ids === undefined && (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > 50)) {
      throw new BadRequestException('limit must be an integer from 1 to 50.');
    }
    if (input.ids !== undefined && (input.ids.length < 1 || input.ids.length > 50 || new Set(input.ids).size !== input.ids.length)) {
      throw new BadRequestException('Message IDs must contain 1 to 50 unique values.');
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
        roomMessageVisibleToUser(userId),
      ];
      if (input.ids !== undefined) {
        predicates.push(inArray(roomMessages.id, input.ids));
      } else if (cursor !== undefined && !(isAfterPage && cursor.sequence === 0)) {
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
          editedAt: roomMessages.editedAt,
          deletedAt: roomMessages.deletedAt,
          replyToMessageId: roomMessages.replyToMessageId,
          sender: {
            userId: profiles.userId,
            username: profiles.username,
            displayName: profiles.displayName,
          },
        })
        .from(roomMessages)
        .innerJoin(profiles, eq(profiles.userId, roomMessages.userId))
        .where(and(...predicates))
        .orderBy(input.ids !== undefined ? asc(roomMessages.sequence) : isAfterPage ? asc(roomMessages.sequence) : desc(roomMessages.sequence))
        .limit(input.ids !== undefined ? input.ids.length : input.limit + 1);

      const hasMore = input.ids === undefined && rows.length > input.limit;
      const pageRows = hasMore ? rows.slice(0, input.limit) : rows;
      const messages = await attachRoomMessageReplyPreviews(tx, userId, roomId, pageRows);
      const lastRow = pageRows.at(-1);
      return {
        messages,
        nextCursor: input.ids === undefined && hasMore && lastRow ? encodeMessageCursor(roomId, lastRow.sequence) : null,
        latestCursor,
      };
    });
  }

  async searchMessages(
    roomId: string,
    userId: string,
    input: RoomMessageSearchQuery,
  ): Promise<RoomMessageSearchPage> {
    await this.rateLimiter.consumeShared('room-message-search', userId, 60, 60_000);
    const cursor = input.cursor === undefined
      ? undefined
      : decodeMessageSearchCursor(input.cursor, roomId, input.query);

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

      const predicates = [
        eq(roomMessages.roomId, roomId),
        isNull(roomMessages.deletedAt),
        sql`to_tsvector('simple', ${roomMessages.content}) @@ websearch_to_tsquery('simple', ${input.query})`,
        roomMessageVisibleToUser(userId),
      ];
      if (cursor !== undefined) predicates.push(lt(roomMessages.sequence, cursor));

      const rows = await tx
        .select({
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
        .from(roomMessages)
        .innerJoin(profiles, eq(profiles.userId, roomMessages.userId))
        .where(and(...predicates))
        .orderBy(desc(roomMessages.sequence))
        .limit(input.limit + 1);

      const hasMore = rows.length > input.limit;
      const pageRows = hasMore ? rows.slice(0, input.limit) : rows;
      const messages = await attachRoomMessageReplyPreviews(tx, userId, roomId, pageRows);
      const lastRow = pageRows.at(-1);
      return {
        messages,
        nextCursor: hasMore && lastRow ? encodeMessageSearchCursor(roomId, input.query, lastRow.sequence) : null,
      };
    });
  }

}
