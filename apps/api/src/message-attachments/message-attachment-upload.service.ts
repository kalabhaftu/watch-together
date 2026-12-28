import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';
import {
  MAX_MESSAGE_ATTACHMENT_BYTES,
  isSafeMessageAttachmentFileName,
  type MessageAttachment,
} from '../../../../packages/contracts/message-attachments.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { messageAttachments, roomMembers, rooms, users } from '../database/schema.js';
import { DirectMessageConversationAccessService } from '../social/direct-message-conversation-access.service.js';
import { reservePrivateMediaStorage } from '../media-storage/media-storage-quota.js';
import {
  MessageAttachmentSizeMismatchError,
  MessageAttachmentStorageService,
  MessageAttachmentTooLargeError,
} from './message-attachment-storage.service.js';

const UPLOADING_RESERVATION_MS = 60 * 60 * 1_000;
const PENDING_ATTACHMENT_LIFETIME_MS = 24 * 60 * 60 * 1_000;
const UPLOADS_PER_USER_PER_MINUTE = 20;

type AttachmentScope = { roomId: string } | { conversationId: string };

@Injectable()
export class MessageAttachmentUploadService {
  private readonly logger = new Logger(MessageAttachmentUploadService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly storage: MessageAttachmentStorageService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly directMessageAccess: DirectMessageConversationAccessService,
  ) {}

  async uploadRoom(
    ownerId: string,
    roomId: string,
    fileName: string,
    expectedSizeBytes: number,
    body: Readable,
  ): Promise<MessageAttachment> {
    return this.upload(ownerId, { roomId }, fileName, expectedSizeBytes, body);
  }

  async uploadConversation(
    ownerId: string,
    conversationId: string,
    fileName: string,
    expectedSizeBytes: number,
    body: Readable,
  ): Promise<MessageAttachment> {
    return this.upload(ownerId, { conversationId }, fileName, expectedSizeBytes, body);
  }

  async discardPending(ownerId: string, attachmentId: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      const [attachment] = await tx.select({ status: messageAttachments.status })
        .from(messageAttachments)
        .where(and(
          eq(messageAttachments.id, attachmentId),
          eq(messageAttachments.ownerId, ownerId),
        ))
        .for('update')
        .limit(1);
      if (!attachment) return;
      if (attachment.status !== 'pending') {
        throw new ConflictException('Only an unattached message upload can be removed.');
      }

      // The row lock prevents a concurrent message send from attaching this ID while its file is removed.
      await this.storage.remove(attachmentId);
      await tx.delete(messageAttachments).where(and(
        eq(messageAttachments.id, attachmentId),
        eq(messageAttachments.ownerId, ownerId),
        eq(messageAttachments.status, 'pending'),
      ));
    });
  }

  private async upload(
    ownerId: string,
    scope: AttachmentScope,
    fileName: string,
    expectedSizeBytes: number,
    body: Readable,
  ): Promise<MessageAttachment> {
    if (!isSafeMessageAttachmentFileName(fileName)) {
      throw new BadRequestException('The attachment file name is invalid.');
    }
    if (!Number.isSafeInteger(expectedSizeBytes) || expectedSizeBytes < 1) {
      throw new BadRequestException('The attachment size is invalid.');
    }
    if (expectedSizeBytes > MAX_MESSAGE_ATTACHMENT_BYTES) {
      throw new PayloadTooLargeException('Each message attachment must be 4 MiB or smaller.');
    }
    await this.rateLimiter.consumeShared('message-attachment-upload', ownerId, UPLOADS_PER_USER_PER_MINUTE, 60_000);

    const id = randomUUID();
    const now = new Date();
    const reservationExpiry = new Date(now.getTime() + UPLOADING_RESERVATION_MS);
    await this.database.db.transaction(async (tx) => {
      await this.assertCanUpload(tx, ownerId, scope);
      await reservePrivateMediaStorage(tx, { addedBytes: expectedSizeBytes });
      await tx.insert(messageAttachments).values({
        id,
        ownerId,
        roomId: 'roomId' in scope ? scope.roomId : null,
        conversationId: 'conversationId' in scope ? scope.conversationId : null,
        fileName,
        sizeBytes: expectedSizeBytes,
        status: 'uploading',
        expiresAt: reservationExpiry,
      });
    });

    let stagingName: string | undefined;
    let published = false;
    try {
      const staged = await this.storage.stage(id, body, expectedSizeBytes);
      stagingName = staged.stagingName;
      await this.storage.publish(staged);
      published = true;
      const expiresAt = new Date(Date.now() + PENDING_ATTACHMENT_LIFETIME_MS);
      const attachment = await this.database.db.transaction(async (tx) => {
        await this.assertCanUpload(tx, ownerId, scope);
        const [updated] = await tx.update(messageAttachments)
          .set({
            status: 'pending',
            mediaType: staged.mediaType,
            sha256: staged.sha256,
            expiresAt,
          })
          .where(and(
            eq(messageAttachments.id, id),
            eq(messageAttachments.ownerId, ownerId),
            eq(messageAttachments.status, 'uploading'),
          ))
          .returning({
            id: messageAttachments.id,
            fileName: messageAttachments.fileName,
            mediaType: messageAttachments.mediaType,
            sizeBytes: messageAttachments.sizeBytes,
          });
        if (!updated || !updated.mediaType) {
          throw new ConflictException('The attachment upload could not be finalized.');
        }
        return updated;
      });
      return { ...attachment, mediaType: attachment.mediaType as MessageAttachment['mediaType'] };
    } catch (error) {
      await this.discardFailedUpload(id, ownerId, published, stagingName);
      if (error instanceof MessageAttachmentTooLargeError) {
        throw new PayloadTooLargeException('Each message attachment must be 4 MiB or smaller.');
      }
      if (error instanceof MessageAttachmentSizeMismatchError) {
        throw new BadRequestException('The uploaded attachment size did not match its declared size.');
      }
      throw error;
    }
  }

  private async assertCanUpload(
    tx: Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0],
    ownerId: string,
    scope: AttachmentScope,
  ): Promise<void> {
    if ('roomId' in scope) {
      const [room] = await tx.select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, scope.roomId))
        .for('share')
        .limit(1);
      const [activeOwner] = await tx.select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, ownerId), isNull(users.deletedAt)))
        .for('share')
        .limit(1);
      if (!activeOwner) throw new NotFoundException('Message destination not found.');
      if (!room) throw new NotFoundException('Room not found.');
      const [membership] = await tx.select({ userId: roomMembers.userId })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, scope.roomId), eq(roomMembers.userId, ownerId)))
        .for('share')
        .limit(1);
      if (!membership) throw new NotFoundException('Room not found.');
      return;
    }
    await this.directMessageAccess.authorizeInTransaction(tx, scope.conversationId, ownerId, true);
  }

  private async discardFailedUpload(
    attachmentId: string,
    ownerId: string,
    published: boolean,
    stagingName: string | undefined,
  ): Promise<void> {
    try {
      // A failed conditional publish may have collided with an existing object.
      // Leave uncertain stored objects to the age- and database-aware reconciler.
      if (published) await this.storage.remove(attachmentId);
      else if (stagingName) await this.storage.removeStaging(attachmentId, stagingName);
      await this.database.db.delete(messageAttachments).where(and(
        eq(messageAttachments.id, attachmentId),
        eq(messageAttachments.ownerId, ownerId),
      ));
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
        ? error.code
        : 'unknown';
      this.logger.warn(`A failed attachment upload will be removed by the storage reconciler (${code}).`);
    }
  }
}
