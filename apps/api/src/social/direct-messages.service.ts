import { Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import {
  directConversations,
  directMessages,
  directMessageReadPositions,
  friendships,
  profiles,
  userBlocks,
  users,
} from '../database/schema.js';

const peerProfiles = alias(profiles, 'direct_message_peer_profiles');
const peerUsers = alias(users, 'direct_message_peer_users');
const unreadMessages = alias(directMessages, 'direct_message_unread_messages');
const unreadReadPosition = alias(directMessageReadPositions, 'direct_message_unread_read_position');

type ConversationQuery = Pick<ApplicationDatabase, 'select'>;

function peerUserIdExpression(userId: string) {
  return sql<string>`CASE
    WHEN ${directConversations.userOneId} = ${userId}
    THEN ${directConversations.userTwoId}
    ELSE ${directConversations.userOneId}
  END`;
}

function mutualFriendJoin() {
  return and(
    eq(friendships.userOneId, directConversations.userOneId),
    eq(friendships.userTwoId, directConversations.userTwoId),
  );
}

function mapConversation(row: {
  id: string;
  peer: { id: string; username: string; displayName: string; isDeleted: boolean };
  lastMessageId: string | null;
  lastMessageSenderId: string | null;
  lastMessageContent: string | null;
  lastMessageCreatedAt: Date | null;
  lastMessageSequence: number | null;
  lastMessageEditedAt: Date | null;
  lastMessageDeletedAt: Date | null;
  lastMessageAttachmentCount: number | null;
  unreadCount: number;
}) {
  const messagePreview =
    row.lastMessageContent === null
      ? null
      : Array.from(row.lastMessageContent).slice(0, 240).join('');
  return {
    id: row.id,
    peer: row.peer,
    unreadCount: row.unreadCount,
    lastMessage:
      row.lastMessageId === null ||
      row.lastMessageSenderId === null ||
      row.lastMessageContent === null ||
      row.lastMessageCreatedAt === null ||
      row.lastMessageSequence === null ||
      row.lastMessageAttachmentCount === null
        ? null
        : {
            id: row.lastMessageId,
            senderId: row.lastMessageSenderId,
            content: messagePreview,
            createdAt: row.lastMessageCreatedAt.toISOString(),
            sequence: row.lastMessageSequence,
            editedAt: row.lastMessageEditedAt?.toISOString() ?? null,
            deletedAt: row.lastMessageDeletedAt?.toISOString() ?? null,
            attachmentCount: row.lastMessageAttachmentCount,
          },
  };
}

async function conversationSummaryWith(query: ConversationQuery, conversationId: string, userId: string) {
  const [row] = await query
    .select({
      id: directConversations.id,
      peer: {
        id: peerProfiles.userId,
        username: peerProfiles.username,
        displayName: peerProfiles.displayName,
        isDeleted: sql<boolean>`${peerUsers.deletedAt} IS NOT NULL`,
      },
      lastMessageId: directMessages.id,
      lastMessageSenderId: directMessages.senderId,
      lastMessageContent: directMessages.content,
      lastMessageCreatedAt: directMessages.createdAt,
      lastMessageSequence: directMessages.sequence,
      lastMessageEditedAt: directMessages.editedAt,
      lastMessageDeletedAt: directMessages.deletedAt,
      lastMessageAttachmentCount: directMessages.attachmentCount,
      unreadCount: unreadCountExpression(userId),
    })
    .from(directConversations)
    .innerJoin(friendships, mutualFriendJoin())
    .innerJoin(peerProfiles, eq(peerProfiles.userId, peerUserIdExpression(userId)))
    .innerJoin(peerUsers, eq(peerUsers.id, peerUserIdExpression(userId)))
    .leftJoin(
      directMessages,
      and(
        eq(directMessages.conversationId, directConversations.id),
        eq(directMessages.sequence, directConversations.messageSequence),
      ),
    )
    .where(
      and(
        eq(directConversations.id, conversationId),
        or(eq(directConversations.userOneId, userId), eq(directConversations.userTwoId, userId)),
        sql`NOT EXISTS (
          SELECT 1 FROM ${userBlocks} blocked_pair
          WHERE (blocked_pair.blocker_id = ${directConversations.userOneId} AND blocked_pair.blocked_id = ${directConversations.userTwoId})
             OR (blocked_pair.blocker_id = ${directConversations.userTwoId} AND blocked_pair.blocked_id = ${directConversations.userOneId})
        )`,
      ),
    )
    .limit(1);
  if (!row) throw new NotFoundException('Conversation not found.');
  return mapConversation(row);
}

async function conversationListWith(query: ConversationQuery, userId: string) {
  const rows = await query
    .select({
      id: directConversations.id,
      peer: {
        id: peerProfiles.userId,
        username: peerProfiles.username,
        displayName: peerProfiles.displayName,
        isDeleted: sql<boolean>`${peerUsers.deletedAt} IS NOT NULL`,
      },
      lastMessageId: directMessages.id,
      lastMessageSenderId: directMessages.senderId,
      lastMessageContent: directMessages.content,
      lastMessageCreatedAt: directMessages.createdAt,
      lastMessageSequence: directMessages.sequence,
      lastMessageEditedAt: directMessages.editedAt,
      lastMessageDeletedAt: directMessages.deletedAt,
      lastMessageAttachmentCount: directMessages.attachmentCount,
      unreadCount: unreadCountExpression(userId),
      updatedAt: directConversations.updatedAt,
    })
    .from(directConversations)
    .innerJoin(friendships, mutualFriendJoin())
    .innerJoin(peerProfiles, eq(peerProfiles.userId, peerUserIdExpression(userId)))
    .innerJoin(peerUsers, eq(peerUsers.id, peerUserIdExpression(userId)))
    .leftJoin(
      directMessages,
      and(
        eq(directMessages.conversationId, directConversations.id),
        eq(directMessages.sequence, directConversations.messageSequence),
      ),
    )
    .where(
      and(
        or(eq(directConversations.userOneId, userId), eq(directConversations.userTwoId, userId)),
        sql`NOT EXISTS (
          SELECT 1 FROM ${userBlocks} blocked_pair
          WHERE (blocked_pair.blocker_id = ${directConversations.userOneId} AND blocked_pair.blocked_id = ${directConversations.userTwoId})
             OR (blocked_pair.blocker_id = ${directConversations.userTwoId} AND blocked_pair.blocked_id = ${directConversations.userOneId})
        )`,
      ),
    )
    .orderBy(desc(directConversations.updatedAt), desc(directConversations.id));
  return rows.map(({ updatedAt: _updatedAt, ...row }) => mapConversation(row));
}

function unreadCountExpression(userId: string) {
  return sql<number>`(
    SELECT LEAST(count(*), 2147483647)::float8
    FROM ${unreadMessages}
    WHERE ${unreadMessages.conversationId} = ${directConversations.id}
      AND ${unreadMessages.senderId} = ${peerUserIdExpression(userId)}
      AND ${unreadMessages.deletedAt} IS NULL
      AND ${unreadMessages.sequence} > COALESCE((
        SELECT ${unreadReadPosition.lastReadSequence}
        FROM ${unreadReadPosition}
        WHERE ${unreadReadPosition.conversationId} = ${directConversations.id}
          AND ${unreadReadPosition.userId} = ${userId}
      ), 0)
  )`;
}

function canonicalPair(left: string, right: string): [string, string] {
  return left < right ? [left, right] : [right, left];
}

@Injectable()
export class DirectMessagesService {
  constructor(private readonly database: DatabaseService) {}

  async listConversations(userId: string) {
    return this.database.db.transaction(async (tx) => {
      const currentPeers = await tx
        .select({ peerId: peerUserIdExpression(userId) })
        .from(directConversations)
        .innerJoin(friendships, mutualFriendJoin())
        .where(or(eq(directConversations.userOneId, userId), eq(directConversations.userTwoId, userId)));
      const userIds = [...new Set([userId, ...currentPeers.map(({ peerId }) => peerId)])].sort();
      const lockedUsers = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(inArray(users.id, userIds))
        .orderBy(asc(users.id))
        .for('share');
      if (lockedUsers.length !== userIds.length) throw new NotFoundException('Conversation not found.');
      if (lockedUsers.some((user) => user.id === userId && user.deletedAt !== null)) {
        throw new NotFoundException('Conversation not found.');
      }
      return { conversations: await conversationListWith(tx, userId) };
    });
  }

  async createConversation(userId: string, peerId: string) {
    if (userId === peerId) throw new NotFoundException('Conversation not found.');
    const [userOneId, userTwoId] = canonicalPair(userId, peerId);
    return this.database.db.transaction(async (tx) => {
      const lockedUsers = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(inArray(users.id, [userOneId, userTwoId]))
        .orderBy(asc(users.id))
        .for('update');
      if (lockedUsers.length !== 2 || lockedUsers.some((user) => user.deletedAt !== null)) {
        throw new NotFoundException('Account not found.');
      }

      const [friendship] = await tx
        .select({ userOneId: friendships.userOneId })
        .from(friendships)
        .where(
          and(
            eq(friendships.userOneId, userOneId),
            eq(friendships.userTwoId, userTwoId),
            sql`NOT EXISTS (
              SELECT 1 FROM ${userBlocks} blocked_pair
              WHERE (blocked_pair.blocker_id = ${userOneId} AND blocked_pair.blocked_id = ${userTwoId})
                 OR (blocked_pair.blocker_id = ${userTwoId} AND blocked_pair.blocked_id = ${userOneId})
            )`,
          ),
        )
        .limit(1);
      if (!friendship) throw new NotFoundException('Conversation not found.');

      await tx
        .insert(directConversations)
        .values({ userOneId, userTwoId })
        .onConflictDoNothing({ target: [directConversations.userOneId, directConversations.userTwoId] });
      const [conversation] = await tx
        .select({ id: directConversations.id })
        .from(directConversations)
        .where(and(eq(directConversations.userOneId, userOneId), eq(directConversations.userTwoId, userTwoId)))
        .for('update')
        .limit(1);
      if (!conversation) throw new Error('Conversation insert did not return an accessible conversation.');

      return { conversation: await conversationSummaryWith(tx, conversation.id, userId) };
    });
  }
}
