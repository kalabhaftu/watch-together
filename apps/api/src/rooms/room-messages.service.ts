import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, isNull, lt, sql } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { isUniqueViolation } from '../auth/database-errors.js';
import { DatabaseService } from '../database/database.service.js';
import { profiles, roomMembers, roomMessages, rooms } from '../database/schema.js';
import { roomMessagePlaybackTimes } from '../database/room-message-playback-times.schema.js';
import { captureRoomMessagePlaybackTime, hasRoomMessagePlaybackTime } from './room-message-playback-time.js';
import type { RoomMessageView } from './room-message-types.js';
import { RoomEventHub } from './room-event-hub.js';
import { notifyRoomMentions } from './room-mentions.js';
import { attachRoomMessageReplyPreviews } from './room-message-reply-previews.js';
import { roomMessageVisibleToUser } from './room-message-visibility.js';
import { validateRoomMessageContent } from './room-message-validation.js';
import { assertRoomChatEnabled } from './room-chat-permissions-access.js';
import {
  attachPendingMessageAttachments,
  readMessageAttachmentIds,
} from '../message-attachments/message-attachment-message-links.js';

const ROOM_MESSAGE_POSTS_PER_USER_PER_MINUTE = 30;

const ROOM_MESSAGE_CLIENT_ID_UNIQUE = 'room_messages_room_user_client_message_id_unique';

@Injectable()
export class RoomMessagesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly events: RoomEventHub,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async postMessage(
    roomId: string,
    userId: string,
    content: string,
    clientMessageId?: string,
    replyToMessageId?: string,
    attachmentIds: readonly string[] = [],
    includePlaybackTime = false,
  ): Promise<RoomMessageView> {
    if (!(content === '' && attachmentIds.length > 0)) validateRoomMessageContent(content);
    await this.rateLimiter.consumeShared('room-message-post', userId, ROOM_MESSAGE_POSTS_PER_USER_PER_MINUTE, 60_000);

    const [precheckedMembership] = await this.database.db
      .select({ userId: roomMembers.userId })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
      .limit(1);
    if (!precheckedMembership) throw new NotFoundException('Room not found.');

    let message: RoomMessageView;
    let created = false;
    try {
      const result = await this.database.db.transaction(async (tx) => {
        // Locking the room first preserves the order used by join/leave and serializes message sequence allocation.
        const [room] = await tx
          .select({ id: rooms.id, chatEnabled: rooms.chatEnabled })
          .from(rooms)
          .where(eq(rooms.id, roomId))
          .for('update')
          .limit(1);
        if (!room) throw new NotFoundException('Room not found.');

        const [membership] = await tx
          .select({ userId: roomMembers.userId })
          .from(roomMembers)
          .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
          .limit(1);
        if (!membership) throw new NotFoundException('Room not found.');

        if (clientMessageId !== undefined) {
          const [existing] = await tx
            .select({
              id: roomMessages.id,
              roomId: roomMessages.roomId,
              sequence: roomMessages.sequence,
              content: roomMessages.content,
              createdAt: roomMessages.createdAt,
              editedAt: roomMessages.editedAt,
              deletedAt: roomMessages.deletedAt,
              replyToMessageId: roomMessages.replyToMessageId,
              sender: {
                userId: profiles.userId,
                username: profiles.username,
                displayName: profiles.displayName,
              },
            })
            .from(roomMessages)
            .innerJoin(profiles, eq(profiles.userId, roomMessages.userId))
            .where(and(
              eq(roomMessages.roomId, roomId),
              eq(roomMessages.userId, userId),
              eq(roomMessages.clientMessageId, clientMessageId),
            ))
            .limit(1);
          if (existing) {
            const existingAttachmentIds = await readMessageAttachmentIds(tx, { roomId }, existing.id);
            const existingHasPlaybackTime = await hasRoomMessagePlaybackTime(tx, existing.id);
            if (existing.content !== content || existing.replyToMessageId !== (replyToMessageId ?? null) ||
              !sameOrderedIds(existingAttachmentIds, attachmentIds) || existingHasPlaybackTime !== includePlaybackTime) {
              throw new ConflictException({
                code: 'ROOM_MESSAGE_IDEMPOTENCY_CONFLICT',
                message: 'This client message ID was already used for a different message payload.',
              });
            }
            const [message] = await attachRoomMessageReplyPreviews(tx, userId, roomId, [existing]);
            if (!message) throw new Error('Message replay did not return a message');
            return { message, created: false };
          }
        }

        // Replays above do not create a message. New posts must respect the current
        // room setting while the room lock is held, including posts by the owner.
        assertRoomChatEnabled(room.chatEnabled);

        if (replyToMessageId) {
          const [replyTarget] = await tx
            .select({ id: roomMessages.id })
            .from(roomMessages)
            .where(and(
              eq(roomMessages.id, replyToMessageId),
              eq(roomMessages.roomId, roomId),
              isNull(roomMessages.deletedAt),
              roomMessageVisibleToUser(userId),
            ))
            .for('share')
            .limit(1);
          if (!replyTarget) throw new NotFoundException('Reply target not found.');
        }

        const [allocation] = await tx
          .update(rooms)
          .set({ messageSequence: sql`${rooms.messageSequence} + 1` })
          .where(and(eq(rooms.id, roomId), lt(rooms.messageSequence, Number.MAX_SAFE_INTEGER)))
          .returning({ sequence: rooms.messageSequence });
        if (!allocation) {
          throw new ConflictException({
            code: 'ROOM_MESSAGE_SEQUENCE_LIMIT_REACHED',
            message: 'This room has reached its message limit.',
          });
        }

        const createdAt = new Date();
        const positionMs = includePlaybackTime ? await captureRoomMessagePlaybackTime(tx, roomId, createdAt) : null;
        const [row] = await tx
          .insert(roomMessages)
          .values({
            roomId,
            userId,
            clientMessageId,
            replyToMessageId: replyToMessageId ?? null,
            sequence: allocation.sequence,
            content,
            attachmentCount: attachmentIds.length,
            createdAt,
          })
          .returning({
            id: roomMessages.id,
            roomId: roomMessages.roomId,
            sequence: roomMessages.sequence,
            content: roomMessages.content,
            createdAt: roomMessages.createdAt,
            editedAt: roomMessages.editedAt,
            deletedAt: roomMessages.deletedAt,
            replyToMessageId: roomMessages.replyToMessageId,
          });
        if (!row) throw new Error('Message creation did not return a message');
        if (positionMs !== null) await tx.insert(roomMessagePlaybackTimes).values({ messageId: row.id, positionMs });

        await attachPendingMessageAttachments(tx, {
          attachmentIds,
          ownerId: userId,
          messageId: row.id,
          scope: { roomId },
        });

        const [sender] = await tx
          .select({ userId: profiles.userId, username: profiles.username, displayName: profiles.displayName })
          .from(profiles)
          .where(eq(profiles.userId, userId))
          .limit(1);
        if (!sender) throw new NotFoundException('Room not found.');

        await notifyRoomMentions(tx, roomId, userId, content);

        const [message] = await attachRoomMessageReplyPreviews(tx, userId, roomId, [{ ...row, sender }]);
        if (!message) throw new Error('Message creation did not return a message');
        return { message, created: true };
      });
      message = result.message;
      created = result.created;
    } catch (error) {
      if (!clientMessageId || !isUniqueViolation(error, ROOM_MESSAGE_CLIENT_ID_UNIQUE)) throw error;

      // Recover from a unique-index race by loading the committed original under the same room-first lock order.
      message = await this.database.db.transaction(async (tx) => {
        const [room] = await tx
          .select({ id: rooms.id })
          .from(rooms)
          .where(eq(rooms.id, roomId))
          .for('update')
          .limit(1);
        if (!room) throw new NotFoundException('Room not found.');

        const [membership] = await tx
          .select({ userId: roomMembers.userId })
          .from(roomMembers)
          .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
          .limit(1);
        if (!membership) throw new NotFoundException('Room not found.');

        const [existing] = await tx
          .select({
            id: roomMessages.id,
            roomId: roomMessages.roomId,
            sequence: roomMessages.sequence,
            content: roomMessages.content,
            createdAt: roomMessages.createdAt,
            editedAt: roomMessages.editedAt,
            deletedAt: roomMessages.deletedAt,
            replyToMessageId: roomMessages.replyToMessageId,
            sender: {
              userId: profiles.userId,
              username: profiles.username,
              displayName: profiles.displayName,
            },
          })
          .from(roomMessages)
          .innerJoin(profiles, eq(profiles.userId, roomMessages.userId))
          .where(and(
            eq(roomMessages.roomId, roomId),
            eq(roomMessages.userId, userId),
            eq(roomMessages.clientMessageId, clientMessageId),
          ))
          .limit(1);
        if (!existing) throw error;
        const existingAttachmentIds = await readMessageAttachmentIds(tx, { roomId }, existing.id);
        const existingHasPlaybackTime = await hasRoomMessagePlaybackTime(tx, existing.id);
        if (existing.content !== content || existing.replyToMessageId !== (replyToMessageId ?? null) ||
          !sameOrderedIds(existingAttachmentIds, attachmentIds) || existingHasPlaybackTime !== includePlaybackTime) {
          throw new ConflictException({
            code: 'ROOM_MESSAGE_IDEMPOTENCY_CONFLICT',
            message: 'This client message ID was already used for a different message payload.',
          });
        }
        const [message] = await attachRoomMessageReplyPreviews(tx, userId, roomId, [existing]);
        if (!message) throw new Error('Message replay did not return a message');
        return message;
      });
    }

    if (created) this.events.publishMessages(roomId, message.sequence);
    return message;
  }
}

function sameOrderedIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index]?.toLowerCase());
}
