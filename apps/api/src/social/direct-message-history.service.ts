import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, gt, inArray, lt, or, sql } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import {
  directConversations,
  directMessages,
  directMessageReadPositions,
  friendships,
  profiles,
  userBlocks,
  users,
} from '../database/schema.js';
import { markDirectMessageNotificationRead } from '../notifications/notification-writer.js';
import {
  decodeDirectMessageSearchCursor,
  decodeDirectMessageCursor,
  encodeDirectMessageCursor,
  encodeDirectMessageSearchCursor,
  type DirectMessagePageInput,
} from './direct-message-validation.js';
import type { DirectMessageSearchQuery } from '../../../../packages/contracts/direct-message-search.js';

type DirectMessageTransaction = Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0];

type AuthorizedConversation = {
  id: string;
  userOneId: string;
  userTwoId: string;
  messageSequence: number;
};

function canonicalPair(left: string, right: string): [string, string] {
  return left < right ? [left, right] : [right, left];
}

@Injectable()
export class DirectMessageHistoryService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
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

    return this.database.db.transaction(async (tx) => {
      const conversation = await this.authorizeConversation(tx, conversationId, userId);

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
        messages: pageRows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
        nextCursor: hasMore && lastRow ? encodeDirectMessageCursor(conversationId, lastRow.sequence) : null,
        latestCursor: encodeDirectMessageCursor(conversationId, conversation.messageSequence),
      };
    });
  }

  async searchMessages(conversationId: string, userId: string, input: DirectMessageSearchQuery) {
    this.rateLimiter.consume('direct-message-search', userId, 60, 60_000);
    const cursor = input.cursor === undefined
      ? undefined
      : decodeDirectMessageSearchCursor(input.cursor, conversationId, input.query);

    return this.database.db.transaction(async (tx) => {
      await this.authorizeConversation(tx, conversationId, userId);

      const predicates = [
        eq(directMessages.conversationId, conversationId),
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
        messages: pageRows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
        nextCursor: hasMore && lastRow
          ? encodeDirectMessageSearchCursor(conversationId, input.query, lastRow.sequence)
          : null,
      };
    });
  }

  private async authorizeConversation(
    tx: DirectMessageTransaction,
    conversationId: string,
    userId: string,
  ): Promise<AuthorizedConversation> {
    const [candidate] = await tx
      .select({ userOneId: directConversations.userOneId, userTwoId: directConversations.userTwoId })
      .from(directConversations)
      .where(
        and(
          eq(directConversations.id, conversationId),
          or(eq(directConversations.userOneId, userId), eq(directConversations.userTwoId, userId)),
        ),
      )
      .limit(1);
    if (!candidate) throw new NotFoundException('Conversation not found.');
    const peerId = candidate.userOneId === userId ? candidate.userTwoId : candidate.userOneId;
    const [firstUserId, secondUserId] = canonicalPair(userId, peerId);
    const lockedUsers = await tx
      .select({ id: users.id, deletedAt: users.deletedAt })
      .from(users)
      .where(inArray(users.id, [firstUserId, secondUserId]))
      .orderBy(asc(users.id))
      .for('share');
    if (lockedUsers.length !== 2 || lockedUsers.some((user) => user.id === userId && user.deletedAt !== null)) {
      throw new NotFoundException('Conversation not found.');
    }

    const [conversation] = await tx
      .select({
        id: directConversations.id,
        userOneId: directConversations.userOneId,
        userTwoId: directConversations.userTwoId,
        messageSequence: directConversations.messageSequence,
      })
      .from(directConversations)
      .where(
        and(
          eq(directConversations.id, conversationId),
          or(eq(directConversations.userOneId, userId), eq(directConversations.userTwoId, userId)),
        ),
      )
      .for('share')
      .limit(1);
    if (!conversation || conversation.userOneId !== firstUserId || conversation.userTwoId !== secondUserId) {
      throw new NotFoundException('Conversation not found.');
    }

    const [friendship] = await tx
      .select({ userOneId: friendships.userOneId })
      .from(friendships)
      .where(
        and(
          eq(friendships.userOneId, firstUserId),
          eq(friendships.userTwoId, secondUserId),
          sql`NOT EXISTS (
            SELECT 1 FROM ${userBlocks} blocked_pair
            WHERE (blocked_pair.blocker_id = ${firstUserId} AND blocked_pair.blocked_id = ${secondUserId})
               OR (blocked_pair.blocker_id = ${secondUserId} AND blocked_pair.blocked_id = ${firstUserId})
          )`,
        ),
      )
      .limit(1);
    if (!friendship) throw new NotFoundException('Conversation not found.');
    return conversation;
  }
}
