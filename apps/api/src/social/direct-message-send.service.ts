import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, inArray, lt, or, sql } from 'drizzle-orm';
import type { DirectMessageCreateRequest } from '../../../../packages/contracts/direct-messages.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { directConversations, directMessages, friendships, profiles, userBlocks, users } from '../database/schema.js';
import { createDirectMessageNotification } from '../notifications/notification-writer.js';
import { validateDirectMessageContent } from './direct-message-validation.js';

const DIRECT_MESSAGE_POSTS_PER_USER_PER_MINUTE = 30;
const MAX_SEQUENCE = Number.MAX_SAFE_INTEGER;

type DirectMessageSendInput = Pick<DirectMessageCreateRequest, 'content' | 'clientMessageId'>;

function canonicalPair(left: string, right: string): [string, string] {
  return left < right ? [left, right] : [right, left];
}

@Injectable()
export class DirectMessageSendService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async postMessage(conversationId: string, userId: string, input: DirectMessageSendInput) {
    validateDirectMessageContent(input.content);
    this.rateLimiter.consume(
      'direct-message-post',
      userId,
      DIRECT_MESSAGE_POSTS_PER_USER_PER_MINUTE,
      60_000,
    );

    return this.database.db.transaction(async (tx) => {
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
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.id, [firstUserId, secondUserId]))
        .orderBy(asc(users.id))
        .for('share');
      if (lockedUsers.length !== 2) throw new NotFoundException('Conversation not found.');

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

      const [conversation] = await tx
        .select({
          id: directConversations.id,
          userOneId: directConversations.userOneId,
          userTwoId: directConversations.userTwoId,
        })
        .from(directConversations)
        .where(
          and(
            eq(directConversations.id, conversationId),
            or(eq(directConversations.userOneId, userId), eq(directConversations.userTwoId, userId)),
          ),
        )
        .for('update')
        .limit(1);
      if (!conversation || conversation.userOneId !== firstUserId || conversation.userTwoId !== secondUserId) {
        throw new NotFoundException('Conversation not found.');
      }

      if (input.clientMessageId !== undefined) {
        const [existing] = await tx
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
          .where(
            and(
              eq(directMessages.conversationId, conversationId),
              eq(directMessages.senderId, userId),
              eq(directMessages.clientMessageId, input.clientMessageId),
            ),
          )
          .limit(1);
        if (existing) {
          if (existing.content !== input.content) {
            throw new ConflictException({
              code: 'DIRECT_MESSAGE_IDEMPOTENCY_CONFLICT',
              message: 'This message identifier was already used with different content.',
            });
          }
          return { message: { ...existing, createdAt: existing.createdAt.toISOString() } };
        }
      }

      const [allocation] = await tx
        .update(directConversations)
        .set({
          messageSequence: sql`${directConversations.messageSequence} + 1`,
          updatedAt: new Date(),
        })
        .where(and(eq(directConversations.id, conversationId), lt(directConversations.messageSequence, MAX_SEQUENCE)))
        .returning({ sequence: directConversations.messageSequence, createdAt: directConversations.updatedAt });
      if (!allocation) {
        throw new ConflictException({
          code: 'DIRECT_MESSAGE_SEQUENCE_LIMIT_REACHED',
          message: 'This conversation has reached its message limit.',
        });
      }

      const [row] = await tx
        .insert(directMessages)
        .values({
          conversationId,
          senderId: userId,
          sequence: allocation.sequence,
          content: input.content,
          clientMessageId: input.clientMessageId ?? null,
          createdAt: allocation.createdAt,
        })
        .returning({
          id: directMessages.id,
          conversationId: directMessages.conversationId,
          sequence: directMessages.sequence,
          content: directMessages.content,
          createdAt: directMessages.createdAt,
        });
      if (!row) throw new Error('Direct message insert did not return a row.');

      const [sender] = await tx
        .select({ userId: profiles.userId, username: profiles.username, displayName: profiles.displayName })
        .from(profiles)
        .where(eq(profiles.userId, userId))
        .limit(1);
      if (!sender) throw new NotFoundException('Conversation not found.');
      await createDirectMessageNotification(tx, peerId, conversationId, userId);
      return { message: { ...row, sender, createdAt: row.createdAt.toISOString() } };
    });
  }
}
