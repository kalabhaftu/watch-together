import { Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { and, eq, gt, isNull } from 'drizzle-orm';
import type { Readable } from 'node:stream';
import { DatabaseService } from '../database/database.service.js';
import { directMessages, messageAttachments, roomMembers, roomMessages } from '../database/schema.js';
import { DirectMessageConversationAccessService } from '../social/direct-message-conversation-access.service.js';
import { roomMessageVisibleToUser } from '../rooms/room-message-visibility.js';
import { MessageAttachmentStorageService } from './message-attachment-storage.service.js';

export type AuthorizedMessageAttachment = {
  id: string;
  fileName: string;
  mediaType: string;
  sizeBytes: number;
  stream: Readable;
};

@Injectable()
export class MessageAttachmentReadService {
  constructor(
    private readonly database: DatabaseService,
    private readonly storage: MessageAttachmentStorageService,
    private readonly directMessageAccess: DirectMessageConversationAccessService,
  ) {}

  async openForUser(userId: string, attachmentId: string): Promise<AuthorizedMessageAttachment> {
    const attachment = await this.database.db.transaction(async (tx) => {
      const [row] = await tx.select({
        id: messageAttachments.id,
        fileName: messageAttachments.fileName,
        mediaType: messageAttachments.mediaType,
        sizeBytes: messageAttachments.sizeBytes,
        roomId: messageAttachments.roomId,
        conversationId: messageAttachments.conversationId,
        roomMessageId: messageAttachments.roomMessageId,
        directMessageId: messageAttachments.directMessageId,
      })
        .from(messageAttachments)
        .where(and(eq(messageAttachments.id, attachmentId), eq(messageAttachments.status, 'attached')))
        .limit(1);
      if (!row || !row.mediaType) throw new NotFoundException('Message attachment not found.');

      if (row.roomId && row.roomMessageId) {
        const [visibleMessage] = await tx.select({ id: roomMessages.id })
          .from(roomMessages)
          .innerJoin(roomMembers, eq(roomMembers.roomId, roomMessages.roomId))
          .where(and(
            eq(roomMessages.id, row.roomMessageId),
            eq(roomMessages.roomId, row.roomId),
            eq(roomMembers.userId, userId),
            isNull(roomMessages.deletedAt),
            gt(roomMessages.attachmentCount, 0),
            roomMessageVisibleToUser(userId),
          ))
          .limit(1);
        if (!visibleMessage) throw new NotFoundException('Message attachment not found.');
      } else if (row.conversationId && row.directMessageId) {
        await this.directMessageAccess.authorizeInTransaction(tx, row.conversationId, userId);
        const [visibleMessage] = await tx.select({ id: directMessages.id })
          .from(directMessages)
          .where(and(
            eq(directMessages.id, row.directMessageId),
            eq(directMessages.conversationId, row.conversationId),
            isNull(directMessages.deletedAt),
            gt(directMessages.attachmentCount, 0),
          ))
          .limit(1);
        if (!visibleMessage) throw new NotFoundException('Message attachment not found.');
      } else {
        throw new NotFoundException('Message attachment not found.');
      }

      return row;
    });

    try {
      const stream = await this.storage.open(attachment.id, attachment.sizeBytes);
      return { ...attachment, mediaType: attachment.mediaType!, stream };
    } catch (error) {
      if (hasErrorCode(error, 'ENOENT')) throw new NotFoundException('Message attachment not found.');
      throw new ServiceUnavailableException('Message attachment storage is unavailable.');
    }
  }
}

function hasErrorCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}
