import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { messageAttachments, profiles, roomMembers, roomMessagePins, roomMessages, rooms, roomMessageReactions } from '../database/schema.js';
import { roomMessagePlaybackTimes } from '../database/room-message-playback-times.schema.js';
import { RoomEventHub } from './room-event-hub.js';
import { notifyRoomMentions, roomMentionRecipients } from './room-mentions.js';
import type { RoomMessageView } from './room-message-types.js';
import { attachRoomMessageReplyPreviews } from './room-message-reply-previews.js';
import { validateRoomMessageContent } from './room-message-validation.js';
import { assertRoomChatEnabled } from './room-chat-permissions-access.js';
import { canModerateRoomTarget } from './room-moderation-access.js';

type RoomMessageTransaction = Parameters<Parameters<ApplicationDatabase['transaction']>[0]>[0];
const MESSAGE_MUTATIONS_PER_USER_PER_MINUTE = 30;

@Injectable()
export class RoomMessageMutationsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly events: RoomEventHub,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async editMessage(roomId: string, userId: string, messageId: string, content: string): Promise<RoomMessageView> {
    validateRoomMessageContent(content);
    await this.rateLimiter.consumeShared('room-message-edit', userId, MESSAGE_MUTATIONS_PER_USER_PER_MINUTE, 60_000);

    const result = await this.database.db.transaction(async (tx) => {
      const current = await this.lockAuthoredMessage(tx, roomId, userId, messageId);
      if (current.deletedAt) throw new ConflictException('Deleted messages cannot be edited.');
      if (current.content === content) return { message: current, changed: false };

      const editedAt = new Date();
      const [updated] = await tx
        .update(roomMessages)
        .set({ content, editedAt })
        .where(and(eq(roomMessages.id, messageId), eq(roomMessages.roomId, roomId), isNull(roomMessages.deletedAt)))
        .returning({
          id: roomMessages.id,
          roomId: roomMessages.roomId,
          sequence: roomMessages.sequence,
          content: roomMessages.content,
          createdAt: roomMessages.createdAt,
          editedAt: roomMessages.editedAt,
          deletedAt: roomMessages.deletedAt,
        });
      if (!updated) throw new ConflictException('This message is no longer available for editing.');

      // The room notification is grouped by room, not source message. Notify only newly
      // introduced handles to avoid incrementing the same recipient on every edit.
      const previousRecipients = await roomMentionRecipients(tx, roomId, userId, current.content);
      await notifyRoomMentions(tx, roomId, userId, content, previousRecipients);
      return {
        message: {
          ...updated,
          sender: current.sender,
          replyTo: current.replyTo,
          attachments: current.attachments,
        },
        changed: true,
      };
    });

    if (result.changed) this.publishMutation(roomId);
    return result.message;
  }

  async deleteMessage(roomId: string, userId: string, messageId: string): Promise<void> {
    await this.rateLimiter.consumeShared('room-message-delete', userId, MESSAGE_MUTATIONS_PER_USER_PER_MINUTE, 60_000);

    await this.database.db.transaction(async (tx) => {
      const current = await this.lockMessage(tx, roomId, userId, messageId, 'delete');
      if (current.deletedAt) throw new ConflictException('This message has already been deleted.');

      const deletedAt = new Date();
      const [deleted] = await tx
        .update(roomMessages)
        .set({ content: '', deletedAt, attachmentCount: 0 })
        .where(and(eq(roomMessages.id, messageId), eq(roomMessages.roomId, roomId), isNull(roomMessages.deletedAt)))
        .returning({ id: roomMessages.id });
      if (!deleted) throw new ConflictException('This message is no longer available for deletion.');

      await tx
        .update(messageAttachments)
        .set({ status: 'cleanup_pending' })
        .where(and(
          eq(messageAttachments.roomId, roomId),
          eq(messageAttachments.roomMessageId, messageId),
          eq(messageAttachments.status, 'attached'),
        ));

      await tx.delete(roomMessagePins).where(and(
        eq(roomMessagePins.roomId, roomId),
        eq(roomMessagePins.messageId, messageId),
      ));
      await tx.delete(roomMessageReactions).where(eq(roomMessageReactions.messageId, messageId));
      await tx.delete(roomMessagePlaybackTimes).where(eq(roomMessagePlaybackTimes.messageId, messageId));
    });

    this.publishMutation(roomId);
    this.events.publishMessageReactions(roomId);
  }

  private async lockMessage(
    tx: RoomMessageTransaction,
    roomId: string,
    userId: string,
    messageId: string,
    action: 'edit' | 'delete',
  ) {
    // Keep the same room → membership → message lock order used by joins, removals,
    // account deletion, and room message sends.
    const [room] = await tx
      .select({ id: rooms.id, ownerId: rooms.ownerId, chatEnabled: rooms.chatEnabled })
      .from(rooms)
      .where(eq(rooms.id, roomId))
      .for('update')
      .limit(1);
    if (!room) throw new NotFoundException('Room not found.');

    const [membership] = await tx
      .select({ role: roomMembers.role })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
      .limit(1);
    if (!membership) throw new NotFoundException('Message not found.');
    if (action === 'edit') assertRoomChatEnabled(room.chatEnabled);

    const [message] = await tx
      .select({
        id: roomMessages.id,
        roomId: roomMessages.roomId,
        userId: roomMessages.userId,
        sequence: roomMessages.sequence,
        content: roomMessages.content,
        createdAt: roomMessages.createdAt,
        editedAt: roomMessages.editedAt,
        deletedAt: roomMessages.deletedAt,
        replyToMessageId: roomMessages.replyToMessageId,
      })
      .from(roomMessages)
      .where(and(eq(roomMessages.id, messageId), eq(roomMessages.roomId, roomId)))
      .for('update')
      .limit(1);
    if (!message || (message.userId !== userId && (action !== 'delete' ||
      !await canModerateRoomTarget(tx, room, userId, message.userId)))) {
      throw new NotFoundException('Message not found.');
    }
    return message;
  }

  private async lockAuthoredMessage(
    tx: RoomMessageTransaction,
    roomId: string,
    userId: string,
    messageId: string,
  ): Promise<RoomMessageView> {
    const message = await this.lockMessage(tx, roomId, userId, messageId, 'edit');

    const [sender] = await tx
      .select({ userId: profiles.userId, username: profiles.username, displayName: profiles.displayName })
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .limit(1);
    if (!sender) throw new NotFoundException('Message not found.');

    const [messageView] = await attachRoomMessageReplyPreviews(tx, userId, roomId, [{
      id: message.id,
      roomId: message.roomId,
      sequence: message.sequence,
      content: message.content,
      createdAt: message.createdAt,
      editedAt: message.editedAt,
      deletedAt: message.deletedAt,
      sender,
      replyToMessageId: message.replyToMessageId,
    }]);
    if (!messageView) throw new Error('Message lookup did not return a message');
    return messageView;
  }

  private publishMutation(roomId: string): void {
    this.events.publishMessageMutation(roomId);
  }
}
