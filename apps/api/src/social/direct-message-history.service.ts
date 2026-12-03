import { BadRequestException, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gt, inArray, isNull, lt, sql } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import {
  directMessages,
  directMessageReadPositions,
  profiles,
} from '../database/schema.js';
import { markDirectMessageNotificationRead } from '../notifications/notification-writer.js';
import { DirectMessageConversationAccessService } from './direct-message-conversation-access.service.js';
import { DirectMessageEventsHub } from './direct-message-events-hub.js';
import {
  decodeDirectMessageSearchCursor,
  decodeDirectMessageCursor,
  encodeDirectMessageCursor,
  encodeDirectMessageSearchCursor,
  type DirectMessagePageInput,
} from './direct-message-validation.js';
import type { DirectMessageSearchQuery } from '../../../../packages/contracts/direct-message-search.js';

@Injectable()
export class DirectMessageHistoryService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly access: DirectMessageConversationAccessService,
    private readonly events: DirectMessageEventsHub,
  ) {}

  async listMessages(conversationId: string, userId: string, input: DirectMessagePageInput) {
    if (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > 50) {
      throw new BadRequestException('limit must be an integer from 1 to 50.');
    }
    if (input.cursor !== undefined && input.after !== undefined) {
      throw new BadRequestException('Use either cursor or after, not both.');
    }
    const isAfterPage = input.after !== undefined;
    const cursorValue = isAfterPage ? input.after : input.cursor;
    const cursor = cursorValue === undefined
      ? undefined
      : decodeDirectMessageCursor(cursorValue, conversationId, isAfterPage);

    const result = await this.database.db.transaction(async (tx) => {
      const conversation = await this.access.authorizeInTransaction(tx, conversationId, userId);

      const [previousReadPosition] = await tx
        .select({ lastReadSequence: directMessageReadPositions.lastReadSequence })
        .from(directMessageReadPositions)
        .where(and(
          eq(directMessageReadPositions.conversationId, conversationId),
          eq(directMessageReadPositions.userId, userId),
        ))
        .limit(1);
      const readPositionAdvanced = conversation.messageSequence > (previousReadPosition?.lastReadSequence ?? 0);

      await tx
        .insert(directMessageReadPositions)
        .values({
          conversationId,
          userId,
          lastReadSequence: conversation.messageSequence,
        })
        .onConflictDoUpdate({
          target: [directMessageReadPositions.conversationId, directMessageReadPositions.userId],
          set: {
            lastReadSequence: sql`GREATEST(${directMessageReadPositions.lastReadSequence}, EXCLUDED.last_read_sequence)`,
            updatedAt: new Date(),
          },
        });
      await markDirectMessageNotificationRead(tx, userId, conversationId);

      let peerReadSequence: number | null = null;
      if (!conversation.peerDeleted) {
        const [peerReadPosition] = await tx
          .select({ lastReadSequence: directMessageReadPositions.lastReadSequence })
          .from(directMessageReadPositions)
          .where(and(
            eq(directMessageReadPositions.conversationId, conversationId),
            eq(directMessageReadPositions.userId, conversation.peerId),
          ))
          .limit(1);
        peerReadSequence = peerReadPosition?.lastReadSequence ?? 0;
      }

      const predicates = [eq(directMessages.conversationId, conversationId)];
      if (cursor !== undefined && !(isAfterPage && cursor.sequence === 0)) {
        predicates.push(isAfterPage ? gt(directMessages.sequence, cursor.sequence) : lt(directMessages.sequence, cursor.sequence));
      }
      const rows = await tx
        .select({
          id: directMessages.id,
          conversationId: directMessages.conversationId,
          sequence: directMessages.sequence,
          content: directMessages.content,
          createdAt: directMessages.createdAt,
          editedAt: directMessages.editedAt,
          deletedAt: directMessages.deletedAt,
          sender: {
            userId: profiles.userId,
            username: profiles.username,
            displayName: profiles.displayName,
          },
        })
        .from(directMessages)
        .innerJoin(profiles, eq(profiles.userId, directMessages.senderId))
        .where(and(...predicates))
        .orderBy(isAfterPage ? asc(directMessages.sequence) : desc(directMessages.sequence))
        .limit(input.limit + 1);

      const hasMore = rows.length > input.limit;
      const pageRows = hasMore ? rows.slice(0, input.limit) : rows;
      const lastRow = pageRows.at(-1);
      return {
        page: {
          messages: pageRows.map((row) => ({
            ...row,
            createdAt: row.createdAt.toISOString(),
            editedAt: row.editedAt?.toISOString() ?? null,
            deletedAt: row.deletedAt?.toISOString() ?? null,
          })),
          nextCursor: hasMore && lastRow ? encodeDirectMessageCursor(conversationId, lastRow.sequence) : null,
          latestCursor: encodeDirectMessageCursor(conversationId, conversation.messageSequence),
          peerReadSequence,
        },
        peerId: conversation.peerId,
        peerDeleted: conversation.peerDeleted,
        readPositionAdvanced,
      };
    });

    if (!result.peerDeleted && result.readPositionAdvanced) {
      this.events.publishReadPositionChanged(conversationId, result.peerId);
    }
    return result.page;
  }

  async searchMessages(conversationId: string, userId: string, input: DirectMessageSearchQuery) {
    this.rateLimiter.consume('direct-message-search', userId, 60, 60_000);
    const cursor = input.cursor === undefined
      ? undefined
      : decodeDirectMessageSearchCursor(input.cursor, conversationId, input.query);

    return this.database.db.transaction(async (tx) => {
      await this.access.authorizeInTransaction(tx, conversationId, userId);

      const predicates = [
        eq(directMessages.conversationId, conversationId),
        isNull(directMessages.deletedAt),
        sql`to_tsvector('simple', ${directMessages.content}) @@ websearch_to_tsquery('simple', ${input.query})`,
      ];
      if (cursor !== undefined) predicates.push(lt(directMessages.sequence, cursor));

      const rows = await tx
        .select({
          id: directMessages.id,
          conversationId: directMessages.conversationId,
          sequence: directMessages.sequence,
          content: directMessages.content,
          createdAt: directMessages.createdAt,
          editedAt: directMessages.editedAt,
          deletedAt: directMessages.deletedAt,
          sender: {
            userId: profiles.userId,
            username: profiles.username,
            displayName: profiles.displayName,
          },
        })
        .from(directMessages)
        .innerJoin(profiles, eq(profiles.userId, directMessages.senderId))
        .where(and(...predicates))
        .orderBy(desc(directMessages.sequence))
        .limit(input.limit + 1);

      const hasMore = rows.length > input.limit;
      const pageRows = hasMore ? rows.slice(0, input.limit) : rows;
      const lastRow = pageRows.at(-1);
      return {
        messages: pageRows.map((row) => ({
          ...row,
          createdAt: row.createdAt.toISOString(),
          editedAt: row.editedAt?.toISOString() ?? null,
          deletedAt: row.deletedAt?.toISOString() ?? null,
        })),
        nextCursor: hasMore && lastRow
          ? encodeDirectMessageSearchCursor(conversationId, input.query, lastRow.sequence)
          : null,
      };
    });
  }

  async getChangedMessages(conversationId: string, userId: string, ids: string[]) {
    if (ids.length < 1 || ids.length > 50 || new Set(ids).size !== ids.length) {
      throw new BadRequestException('Message IDs must contain 1 to 50 unique UUIDs.');
    }

    return this.database.db.transaction(async (tx) => {
      await this.access.authorizeInTransaction(tx, conversationId, userId);
      const rows = await tx
        .select({
          id: directMessages.id,
          conversationId: directMessages.conversationId,
          sequence: directMessages.sequence,
          content: directMessages.content,
          createdAt: directMessages.createdAt,
          editedAt: directMessages.editedAt,
          deletedAt: directMessages.deletedAt,
          sender: {
            userId: profiles.userId,
            username: profiles.username,
            displayName: profiles.displayName,
          },
        })
        .from(directMessages)
        .innerJoin(profiles, eq(profiles.userId, directMessages.senderId))
        .where(and(eq(directMessages.conversationId, conversationId), inArray(directMessages.id, ids)))
        .orderBy(asc(directMessages.sequence))
        .limit(ids.length);

      return {
        messages: rows.map((row) => ({
          ...row,
          createdAt: row.createdAt.toISOString(),
          editedAt: row.editedAt?.toISOString() ?? null,
          deletedAt: row.deletedAt?.toISOString() ?? null,
        })),
      };
    });
  }

}
