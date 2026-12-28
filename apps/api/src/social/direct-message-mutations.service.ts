import { Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { DirectMessage } from '../../../../packages/contracts/direct-messages.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { directMessagePins, directMessageReactions, directMessages, messageAttachments, profiles } from '../database/schema.js';
import {
  DirectMessageConversationAccessService,
  type DirectMessageTransaction,
} from './direct-message-conversation-access.service.js';
import { DirectMessageEventsHub } from './direct-message-events-hub.js';
import { attachDirectMessageReplyPreviews } from './direct-message-reply-previews.js';
import { validateDirectMessageContent } from './direct-message-validation.js';

const MESSAGE_MUTATIONS_PER_USER_PER_MINUTE = 30;

type DirectMessageMutationRow = {
  id: string;
  conversationId: string;
  sequence: number;
  content: string;
  createdAt: Date;
  editedAt: Date | null;
  deletedAt: Date | null;
  replyToMessageId: string | null;
};

@Injectable()
export class DirectMessageMutationsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: DirectMessageConversationAccessService,
    private readonly events: DirectMessageEventsHub,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async editMessage(
    conversationId: string,
    messageId: string,
    userId: string,
    content: string,
  ): Promise<{ message: DirectMessage }> {
    validateDirectMessageContent(content);
    await this.rateLimiter.consumeShared('direct-message-mutation', userId, MESSAGE_MUTATIONS_PER_USER_PER_MINUTE, 60_000);

    const outcome = await this.database.db.transaction(async (tx) => {
      const access = await this.access.authorizeInTransaction(tx, conversationId, userId, true);
      const current = await this.lockMessage(tx, conversationId, messageId, userId);
      if (current.deletedAt !== null) throw new NotFoundException('Message not found.');
      if (current.content === content) {
        return { message: await this.toMessage(tx, current, userId), recipients: [] as string[] };
      }

      const [updated] = await tx
        .update(directMessages)
        .set({ content, editedAt: new Date() })
        .where(and(eq(directMessages.id, messageId), eq(directMessages.conversationId, conversationId)))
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
      if (!updated) throw new NotFoundException('Message not found.');
      return {
        message: await this.toMessage(tx, updated, userId),
        recipients: [userId, access.peerId],
      };
    });

    this.publishChange(conversationId, messageId, outcome.recipients);
    return { message: outcome.message };
  }

  async deleteMessage(conversationId: string, messageId: string, userId: string): Promise<void> {
    await this.rateLimiter.consumeShared('direct-message-mutation', userId, MESSAGE_MUTATIONS_PER_USER_PER_MINUTE, 60_000);

    const recipients = await this.database.db.transaction(async (tx) => {
      const access = await this.access.authorizeInTransaction(tx, conversationId, userId, true);
      const current = await this.lockMessage(tx, conversationId, messageId, userId);
      if (current.deletedAt !== null) return [userId, access.peerId];

      const [deleted] = await tx
        .update(directMessages)
        .set({ content: '', attachmentCount: 0, deletedAt: new Date() })
        .where(and(eq(directMessages.id, messageId), eq(directMessages.conversationId, conversationId)))
        .returning({ id: directMessages.id });
      if (!deleted) throw new NotFoundException('Message not found.');
      await tx.delete(directMessageReactions).where(eq(directMessageReactions.messageId, messageId));
      await tx.delete(directMessagePins).where(eq(directMessagePins.messageId, messageId));
      await tx
        .update(messageAttachments)
        .set({ status: 'cleanup_pending' })
        .where(and(
          eq(messageAttachments.conversationId, conversationId),
          eq(messageAttachments.directMessageId, messageId),
          eq(messageAttachments.status, 'attached'),
        ));
      return [userId, access.peerId];
    });

    this.publishChange(conversationId, messageId, recipients);
  }

  private async lockMessage(
    tx: DirectMessageTransaction,
    conversationId: string,
    messageId: string,
    userId: string,
  ): Promise<DirectMessageMutationRow> {
    const [message] = await tx
      .select({
        id: directMessages.id,
        conversationId: directMessages.conversationId,
        sequence: directMessages.sequence,
        senderId: directMessages.senderId,
        content: directMessages.content,
        createdAt: directMessages.createdAt,
        editedAt: directMessages.editedAt,
        deletedAt: directMessages.deletedAt,
        replyToMessageId: directMessages.replyToMessageId,
      })
      .from(directMessages)
      .where(and(eq(directMessages.id, messageId), eq(directMessages.conversationId, conversationId)))
      .for('update')
      .limit(1);
    if (!message || message.senderId !== userId) throw new NotFoundException('Message not found.');
    return {
      id: message.id,
      conversationId: message.conversationId,
      sequence: message.sequence,
      content: message.content,
      createdAt: message.createdAt,
      editedAt: message.editedAt,
      deletedAt: message.deletedAt,
      replyToMessageId: message.replyToMessageId,
    };
  }

  private async toMessage(
    tx: DirectMessageTransaction,
    row: DirectMessageMutationRow,
    senderId: string,
  ): Promise<DirectMessage> {
    const [sender] = await tx
      .select({ userId: profiles.userId, username: profiles.username, displayName: profiles.displayName })
      .from(profiles)
      .where(eq(profiles.userId, senderId))
      .limit(1);
    if (!sender) throw new NotFoundException('Message not found.');
    const [message] = await attachDirectMessageReplyPreviews(tx, row.conversationId, [{
      ...row,
      sender,
    }]);
    if (!message) throw new NotFoundException('Message not found.');
    return message;
  }

  private publishChange(conversationId: string, messageId: string, recipients: string[]): void {
    for (const recipientId of recipients) {
      this.events.publishAccountMessageChanged(recipientId, conversationId);
      this.events.publishConversation(conversationId, recipientId, {
        type: 'message-change',
        payload: { conversationId, messageId },
      });
    }
  }
}
