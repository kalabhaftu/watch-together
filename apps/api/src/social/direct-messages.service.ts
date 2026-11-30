import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, desc, eq, gt, inArray, lt, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import {
  directConversations,
  directMessages,
  friendships,
  profiles,
  userBlocks,
  users,
} from '../database/schema.js';

const DIRECT_MESSAGE_POSTS_PER_USER_PER_MINUTE = 30;
const MAX_MESSAGE_LENGTH = 2_000;
const MAX_SEQUENCE = Number.MAX_SAFE_INTEGER;
const peerProfiles = alias(profiles, 'direct_message_peer_profiles');

export type DirectMessagePageInput = { limit: number; cursor?: string; after?: string };

type ConversationCursor = { conversationId: string; sequence: number };
type ConversationQuery = Pick<ApplicationDatabase, 'select'>;

function encodeCursor(conversationId: string, sequence: number): string {
  return Buffer.from(JSON.stringify({ conversationId, sequence }), 'utf8').toString('base64url');
}

function decodeCursor(value: string, conversationId: string, allowStart: boolean): ConversationCursor {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(value)) {
    throw new BadRequestException('Message cursor is invalid.');
  }

  try {
    const decoded = Buffer.from(value, 'base64url');
    if (decoded.toString('base64url') !== value) throw new Error('non-canonical cursor');
    const parsed: unknown = JSON.parse(decoded.toString('utf8'));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('invalid cursor');
    }
    const cursor = parsed as { conversationId?: unknown; sequence?: unknown };
    if (
      Object.keys(cursor).length !== 2 ||
      typeof cursor.conversationId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cursor.conversationId) ||
      cursor.conversationId.toLowerCase() !== conversationId ||
      typeof cursor.sequence !== 'number' ||
      !Number.isSafeInteger(cursor.sequence) ||
      cursor.sequence < 0 ||
      (!allowStart && cursor.sequence === 0)
    ) {
      throw new Error('invalid cursor fields');
    }
    return { conversationId: cursor.conversationId.toLowerCase(), sequence: cursor.sequence };
  } catch {
    throw new BadRequestException('Message cursor is invalid.');
  }
}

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
  peer: { id: string; username: string; displayName: string };
  lastMessageId: string | null;
  lastMessageSenderId: string | null;
  lastMessageContent: string | null;
  lastMessageCreatedAt: Date | null;
  lastMessageSequence: number | null;
}) {
  const messagePreview =
    row.lastMessageContent === null
      ? null
      : Array.from(row.lastMessageContent).slice(0, 240).join('');
  return {
    id: row.id,
    peer: row.peer,
    lastMessage:
      row.lastMessageId === null ||
      row.lastMessageSenderId === null ||
      row.lastMessageContent === null ||
      row.lastMessageCreatedAt === null ||
      row.lastMessageSequence === null
        ? null
        : {
            id: row.lastMessageId,
            senderId: row.lastMessageSenderId,
            content: messagePreview,
            createdAt: row.lastMessageCreatedAt.toISOString(),
            sequence: row.lastMessageSequence,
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
      },
      lastMessageId: directMessages.id,
      lastMessageSenderId: directMessages.senderId,
      lastMessageContent: directMessages.content,
      lastMessageCreatedAt: directMessages.createdAt,
      lastMessageSequence: directMessages.sequence,
    })
    .from(directConversations)
    .innerJoin(friendships, mutualFriendJoin())
    .innerJoin(peerProfiles, eq(peerProfiles.userId, peerUserIdExpression(userId)))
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
      },
      lastMessageId: directMessages.id,
      lastMessageSenderId: directMessages.senderId,
      lastMessageContent: directMessages.content,
      lastMessageCreatedAt: directMessages.createdAt,
      lastMessageSequence: directMessages.sequence,
      updatedAt: directConversations.updatedAt,
    })
    .from(directConversations)
    .innerJoin(friendships, mutualFriendJoin())
    .innerJoin(peerProfiles, eq(peerProfiles.userId, peerUserIdExpression(userId)))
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

function canonicalPair(left: string, right: string): [string, string] {
  return left < right ? [left, right] : [right, left];
}

function validateContent(content: string): void {
  const count = Array.from(content).length;
  if (!content.trim() || content.includes('\u0000') || count > MAX_MESSAGE_LENGTH) {
    throw new BadRequestException(`content must contain 1–${MAX_MESSAGE_LENGTH} characters.`);
  }
}

@Injectable()
export class DirectMessagesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async listConversations(userId: string) {
    return this.database.db.transaction(async (tx) => {
      const currentPeers = await tx
        .select({ peerId: peerUserIdExpression(userId) })
        .from(directConversations)
        .innerJoin(friendships, mutualFriendJoin())
        .where(or(eq(directConversations.userOneId, userId), eq(directConversations.userTwoId, userId)));
      const userIds = [...new Set([userId, ...currentPeers.map(({ peerId }) => peerId)])].sort();
      const lockedUsers = await tx
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.id, userIds))
        .orderBy(asc(users.id))
        .for('share');
      if (lockedUsers.length !== userIds.length) throw new NotFoundException('Conversation not found.');
      return { conversations: await conversationListWith(tx, userId) };
    });
  }

  async createConversation(userId: string, peerId: string) {
    if (userId === peerId) throw new NotFoundException('Conversation not found.');
    const [userOneId, userTwoId] = canonicalPair(userId, peerId);
    return this.database.db.transaction(async (tx) => {
      const lockedUsers = await tx
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.id, [userOneId, userTwoId]))
        .orderBy(asc(users.id))
        .for('update');
      if (lockedUsers.length !== 2) throw new NotFoundException('Account not found.');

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

  async listMessages(conversationId: string, userId: string, input: DirectMessagePageInput) {
    if (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > 50) {
      throw new BadRequestException('limit must be an integer from 1 to 50.');
    }
    if (input.cursor !== undefined && input.after !== undefined) {
      throw new BadRequestException('Use either cursor or after, not both.');
    }
    const isAfterPage = input.after !== undefined;
    const cursorValue = isAfterPage ? input.after : input.cursor;
    const cursor = cursorValue === undefined ? undefined : decodeCursor(cursorValue, conversationId, isAfterPage);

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
        nextCursor: hasMore && lastRow ? encodeCursor(conversationId, lastRow.sequence) : null,
        latestCursor: encodeCursor(conversationId, conversation.messageSequence),
      };
    });
  }

  async postMessage(conversationId: string, userId: string, content: string) {
    validateContent(content);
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
          content,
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
      return { message: { ...row, sender, createdAt: row.createdAt.toISOString() } };
    });
  }
}
