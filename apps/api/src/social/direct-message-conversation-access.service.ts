import { Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, inArray, or, sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { directConversations, friendships, profiles, userBlocks, users } from '../database/schema.js';

export type DirectMessageTransaction = Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0];

export type AuthorizedDirectMessageConversation = {
  id: string;
  userOneId: string;
  userTwoId: string;
  messageSequence: number;
  peerId: string;
  peerDeleted: boolean;
};

type TypingIdentity = {
  userId: string;
  username: string;
  displayName: string;
  showPresenceToFriends: boolean;
};

function canonicalPair(left: string, right: string): [string, string] {
  return left < right ? [left, right] : [right, left];
}

@Injectable()
export class DirectMessageConversationAccessService {
  constructor(private readonly database: DatabaseService) {}

  async authorize(conversationId: string, userId: string): Promise<{ peerId: string }> {
    const access = await this.readAccess(conversationId, userId, false);
    return { peerId: access.peerId };
  }

  async authorizeTyping(conversationId: string, userId: string): Promise<{ peerId: string; sender: TypingIdentity }> {
    const access = await this.readAccess(conversationId, userId, true);
    if (!access.sender) throw new NotFoundException('Conversation not found.');
    return { peerId: access.peerId, sender: access.sender };
  }

  async authorizeInTransaction(
    tx: DirectMessageTransaction,
    conversationId: string,
    userId: string,
    requireBothAccountsActive = false,
    lockConversationForUpdate = false,
  ): Promise<AuthorizedDirectMessageConversation> {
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
    const peerDeleted = lockedUsers.some((user) => user.id === peerId && user.deletedAt !== null);
    if (requireBothAccountsActive && peerDeleted) throw new NotFoundException('Conversation not found.');

    const conversationQuery = tx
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
      );
    const [conversation] = lockConversationForUpdate
      ? await conversationQuery.for('update').limit(1)
      : await conversationQuery.for('share').limit(1);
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
    return { ...conversation, peerId, peerDeleted };
  }

  private async readAccess(
    conversationId: string,
    userId: string,
    requireBothAccountsActive: boolean,
  ): Promise<{ peerId: string; sender?: TypingIdentity }> {
    return this.database.db.transaction(async (tx) => {
      const { peerId } = await this.authorizeInTransaction(tx, conversationId, userId, requireBothAccountsActive);
      if (!requireBothAccountsActive) return { peerId };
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
