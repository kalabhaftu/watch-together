import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import {
  isDirectMessageReactionEmoji,
  isDirectMessageReactionMessageId,
  type DirectMessageReactionEmoji,
  type DirectMessageReactionGroup,
  type DirectMessageReactionMutationResponse,
  type DirectMessageReactionResponse,
} from '../../../../packages/contracts/direct-message-reactions.js';
import { isMessageReactionEmoji } from '../../../../packages/contracts/message-reaction-emoji.js';
import { MAX_MESSAGE_REACTION_TYPES, compareMessageReactionEmoji } from '../../../../packages/contracts/extended-message-reaction-emoji.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { directMessageReactions, directMessages } from '../database/schema.js';
import { DirectMessageConversationAccessService } from './direct-message-conversation-access.service.js';
import { DirectMessageEventsHub } from './direct-message-events-hub.js';

@Injectable()
export class DirectMessageReactionsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: DirectMessageConversationAccessService,
    private readonly events: DirectMessageEventsHub,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async list(conversationId: string, userId: string, messageIds: readonly string[], extended = false): Promise<DirectMessageReactionResponse> {
    if (messageIds.length < 1 || messageIds.length > 50 || !messageIds.every(isDirectMessageReactionMessageId) ||
      new Set(messageIds.map((id) => id.toLowerCase())).size !== messageIds.length) {
      throw new BadRequestException('Choose 1 to 50 unique message identifiers.');
    }
    const ids = messageIds.map((id) => id.toLowerCase());
    return this.database.db.transaction(async (tx) => {
      await this.access.authorizeInTransaction(tx, conversationId, userId, true);
      // Lock messages before reading reactions so deletion cannot leave a partial result.
      const messages = await tx.select({ id: directMessages.id }).from(directMessages)
        .where(and(eq(directMessages.conversationId, conversationId), inArray(directMessages.id, ids),
          isNull(directMessages.deletedAt))).orderBy(asc(directMessages.id)).for('share');
      if (messages.length !== ids.length) throw new NotFoundException('Message not found.');
      const rows = await tx.select({
        messageId: directMessageReactions.messageId, emoji: directMessageReactions.emoji,
        count: sql<number>`count(*)::int`,
        reactedByMe: sql<boolean>`bool_or(${directMessageReactions.userId} = ${userId})`,
      }).from(directMessageReactions).where(inArray(directMessageReactions.messageId, ids))
        .groupBy(directMessageReactions.messageId, directMessageReactions.emoji);
      const groups = new Map<string, DirectMessageReactionGroup>(ids.map((messageId) => [messageId, { messageId, reactions: [] }]));
      for (const row of rows) {
        if (!isDirectMessageReactionEmoji(row.emoji)) throw new Error('Invalid stored direct-message reaction.');
        if (!extended && !isMessageReactionEmoji(row.emoji)) continue;
        groups.get(row.messageId)?.reactions.push({ emoji: row.emoji, count: row.count, reactedByMe: row.reactedByMe });
      }
      return {
        reactions: ids.map((id) => {
          const group = groups.get(id)!;
          group.reactions.sort((a, b) => compareMessageReactionEmoji(a.emoji, b.emoji));
          return group;
        }),
      };
    });
  }

  async set(
    conversationId: string, messageId: string, userId: string, emoji: DirectMessageReactionEmoji, active: boolean,
  ): Promise<DirectMessageReactionMutationResponse> {
    await this.rateLimiter.consumeShared('direct-message-reaction', userId, 60, 60_000);
    const result = await this.database.db.transaction(async (tx) => {
      const access = await this.access.authorizeInTransaction(tx, conversationId, userId, true);
      // Direct-message deletion uses the same message lock before removing reactions.
      const [message] = await tx.select({ id: directMessages.id }).from(directMessages)
        .where(and(eq(directMessages.id, messageId), eq(directMessages.conversationId, conversationId),
          isNull(directMessages.deletedAt))).for('update').limit(1);
      if (!message) throw new NotFoundException('Message not found.');
      if (active) {
        const existing = await tx.selectDistinct({ emoji: directMessageReactions.emoji })
          .from(directMessageReactions).where(eq(directMessageReactions.messageId, messageId));
        if (existing.length >= MAX_MESSAGE_REACTION_TYPES && !existing.some((row) => row.emoji === emoji)) {
          throw new BadRequestException('This message has reached its reaction variety limit.');
        }
      }
      const changed = active
        ? (await tx.insert(directMessageReactions).values({ messageId, userId, emoji })
          .onConflictDoNothing({ target: [directMessageReactions.messageId, directMessageReactions.userId, directMessageReactions.emoji] })
          .returning({ id: directMessageReactions.messageId })).length > 0
        : (await tx.delete(directMessageReactions).where(and(eq(directMessageReactions.messageId, messageId),
          eq(directMessageReactions.userId, userId), eq(directMessageReactions.emoji, emoji)))
          .returning({ id: directMessageReactions.messageId })).length > 0;
      return { changed, peerId: access.peerId };
    });
    if (result.changed) {
      for (const recipientId of [userId, result.peerId]) {
        this.events.publishAccountMessageChanged(recipientId, conversationId);
        this.events.publishConversation(conversationId, recipientId, {
          type: 'message-change', payload: { conversationId, messageId },
        });
      }
    }
    return { messageId, emoji, active };
  }
}
