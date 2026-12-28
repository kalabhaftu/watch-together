import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, count, desc, eq, isNull } from 'drizzle-orm';
import {
  MAX_DIRECT_MESSAGE_PINS,
  type DirectMessagePinMutationResponse,
  type DirectMessagePinsResponse,
} from '../../../../packages/contracts/direct-message-pins.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { directMessagePins, directMessages, profiles } from '../database/schema.js';
import { DirectMessageConversationAccessService } from './direct-message-conversation-access.service.js';
import { DirectMessageEventsHub } from './direct-message-events-hub.js';
import { attachDirectMessageReplyPreviews } from './direct-message-reply-previews.js';

@Injectable()
export class DirectMessagePinsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: DirectMessageConversationAccessService,
    private readonly events: DirectMessageEventsHub,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async list(conversationId: string, userId: string): Promise<DirectMessagePinsResponse> {
    return this.database.db.transaction(async (tx) => {
      await this.access.authorizeInTransaction(tx, conversationId, userId, true);
      const rows = await tx.select({
        pinnedAt: directMessagePins.pinnedAt,
        id: directMessages.id,
        conversationId: directMessages.conversationId,
        sequence: directMessages.sequence,
        content: directMessages.content,
        createdAt: directMessages.createdAt,
        editedAt: directMessages.editedAt,
        deletedAt: directMessages.deletedAt,
        replyToMessageId: directMessages.replyToMessageId,
        sender: { userId: profiles.userId, username: profiles.username, displayName: profiles.displayName },
      }).from(directMessagePins)
        .innerJoin(directMessages, eq(directMessages.id, directMessagePins.messageId))
        .innerJoin(profiles, eq(profiles.userId, directMessages.senderId))
        .where(and(eq(directMessagePins.conversationId, conversationId),
          eq(directMessages.conversationId, conversationId), isNull(directMessages.deletedAt)))
        .orderBy(desc(directMessagePins.pinnedAt), desc(directMessages.sequence))
        .limit(MAX_DIRECT_MESSAGE_PINS)
        .for('share', { of: directMessages });
      const messages = await attachDirectMessageReplyPreviews(tx, conversationId,
        rows.map(({ pinnedAt: _pinnedAt, ...message }) => message));
      return { pins: rows.map((row, index) => ({ message: messages[index]!, pinnedAt: row.pinnedAt.toISOString() })) };
    });
  }

  async set(
    conversationId: string, messageId: string, userId: string, pinned: boolean,
  ): Promise<DirectMessagePinMutationResponse> {
    await this.rateLimiter.consumeShared('direct-message-pin', userId, 30, 60_000);
    const result = await this.database.db.transaction(async (tx) => {
      // Serializes pin counts and rechecks current friendship under the conversation lock.
      const access = await this.access.authorizeInTransaction(tx, conversationId, userId, true, true);
      const [message] = await tx.select({ id: directMessages.id }).from(directMessages)
        .where(and(eq(directMessages.id, messageId), eq(directMessages.conversationId, conversationId),
          isNull(directMessages.deletedAt))).for('share').limit(1);
      if (!message) throw new NotFoundException('Message not found.');
      const [existing] = await tx.select({ messageId: directMessagePins.messageId }).from(directMessagePins)
        .where(and(eq(directMessagePins.conversationId, conversationId), eq(directMessagePins.messageId, messageId)))
        .limit(1);
      if (Boolean(existing) === pinned) return { changed: false, peerId: access.peerId };
      if (pinned) {
        const [total] = await tx.select({ value: count() }).from(directMessagePins)
          .where(eq(directMessagePins.conversationId, conversationId));
        if ((total?.value ?? 0) >= MAX_DIRECT_MESSAGE_PINS) {
          throw new ConflictException({
            code: 'DIRECT_MESSAGE_PIN_LIMIT_REACHED',
            message: `A conversation can have at most ${MAX_DIRECT_MESSAGE_PINS} pinned messages.`,
          });
        }
        await tx.insert(directMessagePins).values({ conversationId, messageId });
      } else {
        await tx.delete(directMessagePins).where(and(eq(directMessagePins.conversationId, conversationId),
          eq(directMessagePins.messageId, messageId)));
      }
      return { changed: true, peerId: access.peerId };
    });
    if (result.changed) {
      for (const recipientId of [userId, result.peerId]) {
        this.events.publishAccountMessageChanged(recipientId, conversationId);
        this.events.publishConversation(conversationId, recipientId, {
          type: 'message-change', payload: { conversationId, messageId },
        });
      }
    }
    return { messageId, pinned };
  }
}
