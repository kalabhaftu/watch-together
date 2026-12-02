import { Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, inArray, or, sql } from 'drizzle-orm';
import type { DirectMessageTypingEvent } from '../../../../packages/contracts/direct-messages.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { directConversations, friendships, profiles, userBlocks, users } from '../database/schema.js';
import { DirectMessageTypingHub } from './direct-message-typing-hub.js';

const TYPING_UPDATES_PER_USER_PER_MINUTE = 60;

type ConversationAccess = {
  peerId: string;
  sender: Pick<DirectMessageTypingEvent, 'userId' | 'username' | 'displayName'> & {
    showPresenceToFriends: boolean;
  };
};

function canonicalPair(left: string, right: string): [string, string] {
  return left < right ? [left, right] : [right, left];
}

@Injectable()
export class DirectMessageTypingService {
  constructor(
    private readonly database: DatabaseService,
    private readonly events: DirectMessageTypingHub,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async setTyping(conversationId: string, userId: string, isTyping: boolean): Promise<void> {
    const { peerId, sender } = await this.readConversationAccess(conversationId, userId);
    this.rateLimiter.consume('direct-message-typing', userId, TYPING_UPDATES_PER_USER_PER_MINUTE, 60_000);
    if (!sender.showPresenceToFriends) return;

    const event: DirectMessageTypingEvent = {
      userId: sender.userId,
      username: sender.username,
      displayName: sender.displayName,
      isTyping,
    };
    this.events.publish(conversationId, peerId, event);
  }

  async authorizeStream(conversationId: string, userId: string): Promise<void> {
    await this.readConversationAccess(conversationId, userId);
  }

  private async readConversationAccess(conversationId: string, userId: string): Promise<ConversationAccess> {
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

      const [conversation] = await tx
        .select({ userOneId: directConversations.userOneId, userTwoId: directConversations.userTwoId })
        .from(directConversations)
        .where(
          and(
            eq(directConversations.id, conversationId),
            or(eq(directConversations.userOneId, userId), eq(directConversations.userTwoId, userId)),
          ),
        )
        .for('share')
        .limit(1);
      if (
        !conversation || conversation.userOneId !== firstUserId || conversation.userTwoId !== secondUserId
      ) {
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

      const [sender] = await tx
        .select({
          userId: profiles.userId,
          username: profiles.username,
          displayName: profiles.displayName,
          showPresenceToFriends: profiles.showPresenceToFriends,
        })
        .from(profiles)
        .where(eq(profiles.userId, userId))
        .limit(1);
      if (!sender) throw new NotFoundException('Conversation not found.');

      return { peerId, sender };
    });
  }
}
