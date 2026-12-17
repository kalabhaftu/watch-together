import { ConflictException } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, gt } from 'drizzle-orm';
import type { MessageAttachment } from '../../../../packages/contracts/message-attachments.js';
import { messageAttachments } from '../database/schema.js';
import type { DatabaseService } from '../database/database.service.js';

export type MessageAttachmentTransaction = Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0];

type AttachmentScope = { roomId: string } | { conversationId: string };

/** Returns active attachment metadata in message order and attachment position order. */
export async function listMessageAttachments(
  tx: MessageAttachmentTransaction,
  scope: AttachmentScope,
  messageIds: readonly string[],
): Promise<Map<string, MessageAttachment[]>> {
  const result = new Map<string, MessageAttachment[]>();
  if (messageIds.length === 0) return result;

  const rows = 'roomId' in scope
    ? await tx
      .select({ messageId: messageAttachments.roomMessageId, id: messageAttachments.id,
        fileName: messageAttachments.fileName, mediaType: messageAttachments.mediaType,
        sizeBytes: messageAttachments.sizeBytes })
      .from(messageAttachments)
      .where(and(
        eq(messageAttachments.roomId, scope.roomId),
        inArray(messageAttachments.roomMessageId, [...messageIds]),
        eq(messageAttachments.status, 'attached'),
      ))
      .orderBy(asc(messageAttachments.roomMessageId), asc(messageAttachments.position))
    : await tx
      .select({ messageId: messageAttachments.directMessageId, id: messageAttachments.id,
        fileName: messageAttachments.fileName, mediaType: messageAttachments.mediaType,
        sizeBytes: messageAttachments.sizeBytes })
      .from(messageAttachments)
      .where(and(
        eq(messageAttachments.conversationId, scope.conversationId),
        inArray(messageAttachments.directMessageId, [...messageIds]),
        eq(messageAttachments.status, 'attached'),
      ))
      .orderBy(asc(messageAttachments.directMessageId), asc(messageAttachments.position));

  for (const row of rows) {
    if (!row.messageId || !row.mediaType) continue;
    const list = result.get(row.messageId) ?? [];
    list.push({ id: row.id, fileName: row.fileName, mediaType: row.mediaType as MessageAttachment['mediaType'], sizeBytes: row.sizeBytes });
    result.set(row.messageId, list);
  }
  return result;
}

export async function readMessageAttachmentIds(
  tx: MessageAttachmentTransaction,
  scope: AttachmentScope,
  messageId: string,
): Promise<string[]> {
  const rows = 'roomId' in scope
    ? await tx.select({ id: messageAttachments.id })
      .from(messageAttachments)
      .where(and(
        eq(messageAttachments.roomId, scope.roomId),
        eq(messageAttachments.roomMessageId, messageId),
        eq(messageAttachments.status, 'attached'),
      ))
      .orderBy(asc(messageAttachments.position))
    : await tx.select({ id: messageAttachments.id })
      .from(messageAttachments)
      .where(and(
        eq(messageAttachments.conversationId, scope.conversationId),
        eq(messageAttachments.directMessageId, messageId),
        eq(messageAttachments.status, 'attached'),
      ))
      .orderBy(asc(messageAttachments.position));
  return rows.map(({ id }) => id.toLowerCase());
}

export async function attachPendingMessageAttachments(
  tx: MessageAttachmentTransaction,
  input: {
    attachmentIds: readonly string[];
    ownerId: string;
    messageId: string;
    scope: AttachmentScope;
  },
): Promise<void> {
  if (input.attachmentIds.length === 0) return;
  const now = new Date();
  const rows = await tx
    .select({
      id: messageAttachments.id,
      ownerId: messageAttachments.ownerId,
      roomId: messageAttachments.roomId,
      conversationId: messageAttachments.conversationId,
      status: messageAttachments.status,
      expiresAt: messageAttachments.expiresAt,
    })
    .from(messageAttachments)
    .where(inArray(messageAttachments.id, [...input.attachmentIds]))
    .orderBy(asc(messageAttachments.id))
    .for('update');
  const byId = new Map(rows.map((row) => [row.id.toLowerCase(), row]));
  if (byId.size !== input.attachmentIds.length || input.attachmentIds.some((id) => {
    const row = byId.get(id);
    return !row || row.ownerId !== input.ownerId || row.status !== 'pending' || !row.expiresAt || row.expiresAt <= now ||
      ('roomId' in input.scope
        ? row.roomId !== input.scope.roomId || row.conversationId !== null
        : row.conversationId !== input.scope.conversationId || row.roomId !== null);
  })) {
    throw new ConflictException({
      code: 'MESSAGE_ATTACHMENT_UNAVAILABLE',
      message: 'One or more message attachments are no longer available.',
    });
  }

  for (const [position, attachmentId] of input.attachmentIds.entries()) {
    const scopeValues = 'roomId' in input.scope
      ? { roomMessageId: input.messageId, position, status: 'attached' as const, expiresAt: null }
      : { directMessageId: input.messageId, position, status: 'attached' as const, expiresAt: null };
    const scopeCondition = 'roomId' in input.scope
      ? eq(messageAttachments.roomId, input.scope.roomId)
      : eq(messageAttachments.conversationId, input.scope.conversationId);
    const [updated] = await tx.update(messageAttachments)
      .set(scopeValues)
      .where(and(
        eq(messageAttachments.id, attachmentId),
        scopeCondition,
        eq(messageAttachments.ownerId, input.ownerId),
        eq(messageAttachments.status, 'pending'),
        gt(messageAttachments.expiresAt, now),
        isNull('roomId' in input.scope ? messageAttachments.roomMessageId : messageAttachments.directMessageId),
      ))
      .returning({ id: messageAttachments.id });
    if (!updated) {
      throw new ConflictException({
        code: 'MESSAGE_ATTACHMENT_UNAVAILABLE',
        message: 'One or more message attachments are no longer available.',
      });
    }
  }
}
