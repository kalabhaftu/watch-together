import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, isNull, lt, sql } from 'drizzle-orm';
import type { DirectMessage, DirectMessageCreateRequest } from '../../../../packages/contracts/direct-messages.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { isUniqueViolation } from '../auth/database-errors.js';
import { DatabaseService } from '../database/database.service.js';
import { directConversations, directMessages, profiles } from '../database/schema.js';
import { createDirectMessageNotification } from '../notifications/notification-writer.js';
import { DirectMessageConversationAccessService, type DirectMessageTransaction } from './direct-message-conversation-access.service.js';
import { DirectMessageEventsHub } from './direct-message-events-hub.js';
import { attachDirectMessageReplyPreviews } from './direct-message-reply-previews.js';
import {
  attachPendingMessageAttachments,
  readMessageAttachmentIds,
} from '../message-attachments/message-attachment-message-links.js';
import { validateDirectMessageContent } from './direct-message-validation.js';

const DIRECT_MESSAGE_POSTS_PER_USER_PER_MINUTE = 30;
const MAX_SEQUENCE = Number.MAX_SAFE_INTEGER;
const DIRECT_MESSAGE_CLIENT_ID_UNIQUE = 'direct_messages_sender_client_message_unique';

type DirectMessageSendInput = Pick<
  DirectMessageCreateRequest,
  'content' | 'clientMessageId' | 'replyToMessageId' | 'attachmentIds'
>;

@Injectable()
export class DirectMessageSendService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: DirectMessageConversationAccessService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly events: DirectMessageEventsHub,
  ) {}

  async postMessage(conversationId: string, userId: string, input: DirectMessageSendInput) {
    if (input.content !== '' || (input.attachmentIds?.length ?? 0) === 0) {
      validateDirectMessageContent(input.content);
    }
    await this.rateLimiter.consumeShared(
      'direct-message-post',
      userId,
      DIRECT_MESSAGE_POSTS_PER_USER_PER_MINUTE,
      60_000,
    );

    let outcome: { result: { message: DirectMessage }; eventRecipients: string[] | null };
    try {
      outcome = await this.database.db.transaction(async (tx) => {
        const { peerId } = await this.access.authorizeInTransaction(tx, conversationId, userId, true, true);

        if (input.clientMessageId !== undefined) {
          const existing = await this.findExistingMessage(tx, conversationId, userId, input);
          if (existing) return { result: { message: existing }, eventRecipients: null };
        }

        if (input.replyToMessageId) {
          const [replyTarget] = await tx
            .select({ id: directMessages.id })
            .from(directMessages)
            .where(and(
              eq(directMessages.id, input.replyToMessageId),
              eq(directMessages.conversationId, conversationId),
              isNull(directMessages.deletedAt),
            ))
            .for('share')
            .limit(1);
          if (!replyTarget) throw new NotFoundException('Reply target not found.');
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
            attachmentCount: input.attachmentIds?.length ?? 0,
            clientMessageId: input.clientMessageId ?? null,
            replyToMessageId: input.replyToMessageId ?? null,
            createdAt: allocation.createdAt,
          })
          .returning({
            id: directMessages.id,
            conversationId: directMessages.conversationId,
            sequence: directMessages.sequence,
            content: directMessages.content,
            createdAt: directMessages.createdAt,
            editedAt: directMessages.editedAt,
            deletedAt: directMessages.deletedAt,
            replyToMessageId: directMessages.replyToMessageId,
          });
        if (!row) throw new Error('Direct message insert did not return a row.');

        await attachPendingMessageAttachments(tx, {
          attachmentIds: input.attachmentIds ?? [],
          ownerId: userId,
          messageId: row.id,
          scope: { conversationId },
        });

        const [sender] = await tx
          .select({ userId: profiles.userId, username: profiles.username, displayName: profiles.displayName })
          .from(profiles)
          .where(eq(profiles.userId, userId))
          .limit(1);
        if (!sender) throw new NotFoundException('Conversation not found.');
        await createDirectMessageNotification(tx, peerId, conversationId, userId);
        const [message] = await attachDirectMessageReplyPreviews(tx, conversationId, [{
          ...row,
          sender,
        }]);
        if (!message) throw new Error('Direct message insert did not return a message.');
        return {
          result: { message },
          eventRecipients: [peerId, userId],
        };
      });
    } catch (error) {
      if (input.clientMessageId === undefined || !isUniqueViolation(error, DIRECT_MESSAGE_CLIENT_ID_UNIQUE)) throw error;
      const message = await this.database.db.transaction(async (tx) => {
        await this.access.authorizeInTransaction(tx, conversationId, userId, true, true);
        const existing = await this.findExistingMessage(tx, conversationId, userId, input);
        if (!existing) throw error;
        return existing;
      });
      outcome = { result: { message }, eventRecipients: null };
    }

    for (const recipientId of outcome.eventRecipients ?? []) {
      this.events.publish(conversationId, recipientId, {
        type: 'messages-changed',
        payload: { conversationId },
      });
    }
    return outcome.result;
  }

  private async findExistingMessage(
    tx: DirectMessageTransaction,
    conversationId: string,
    userId: string,
    input: DirectMessageSendInput,
  ): Promise<DirectMessage | null> {
    if (input.clientMessageId === undefined) return null;
    const [existing] = await tx
      .select({
        id: directMessages.id,
        conversationId: directMessages.conversationId,
        sequence: directMessages.sequence,
        content: directMessages.content,
        createdAt: directMessages.createdAt,
        editedAt: directMessages.editedAt,
        deletedAt: directMessages.deletedAt,
        replyToMessageId: directMessages.replyToMessageId,
        sender: {
          userId: profiles.userId,
          username: profiles.username,
          displayName: profiles.displayName,
        },
      })
      .from(directMessages)
      .innerJoin(profiles, eq(profiles.userId, directMessages.senderId))
      .where(and(
        eq(directMessages.conversationId, conversationId),
        eq(directMessages.senderId, userId),
        eq(directMessages.clientMessageId, input.clientMessageId),
      ))
      .limit(1);
    if (!existing) return null;
    const existingAttachmentIds = await readMessageAttachmentIds(tx, { conversationId }, existing.id);
    const requestedAttachmentIds = input.attachmentIds ?? [];
    if (
      existing.content !== input.content ||
      existing.replyToMessageId !== (input.replyToMessageId ?? null) ||
      existingAttachmentIds.length !== requestedAttachmentIds.length ||
      existingAttachmentIds.some((id, index) => id !== requestedAttachmentIds[index])
    ) {
      throw new ConflictException({
        code: 'DIRECT_MESSAGE_IDEMPOTENCY_CONFLICT',
        message: 'This message identifier was already used with a different message payload.',
      });
    }
    const [message] = await attachDirectMessageReplyPreviews(tx, conversationId, [existing]);
    if (!message) throw new Error('Direct message replay did not return a message.');
    return message;
  }
}
