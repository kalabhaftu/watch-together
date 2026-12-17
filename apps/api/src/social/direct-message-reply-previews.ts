import { and, eq, inArray } from 'drizzle-orm';
import {
  MAX_DIRECT_MESSAGE_REPLY_EXCERPT,
  type DirectMessage,
  type DirectMessageReplyPreview,
} from '../../../../packages/contracts/direct-messages.js';
import { directMessages, profiles } from '../database/schema.js';
import type { DirectMessageTransaction } from './direct-message-conversation-access.service.js';
import { listMessageAttachments } from '../message-attachments/message-attachment-message-links.js';

export type StoredDirectMessageView = Omit<DirectMessage, 'createdAt' | 'editedAt' | 'deletedAt' | 'replyTo' | 'attachments'> & {
  createdAt: Date;
  editedAt: Date | null;
  deletedAt: Date | null;
  replyToMessageId: string | null;
};

function previewExcerpt(content: string): string {
  const characters = Array.from(content);
  return characters.length <= MAX_DIRECT_MESSAGE_REPLY_EXCERPT
    ? content
    : `${characters.slice(0, MAX_DIRECT_MESSAGE_REPLY_EXCERPT - 1).join('')}…`;
}

/** Call only after the transaction has authorized the viewer for this conversation. */
export async function attachDirectMessageReplyPreviews(
  tx: DirectMessageTransaction,
  conversationId: string,
  rows: readonly StoredDirectMessageView[],
): Promise<DirectMessage[]> {
  const replyIds = [...new Set(rows.flatMap((row) => row.replyToMessageId ? [row.replyToMessageId] : []))];
  const previews = new Map<string, DirectMessageReplyPreview>();

  if (replyIds.length > 0) {
    const targets = await tx
      .select({
        id: directMessages.id,
        conversationId: directMessages.conversationId,
        sequence: directMessages.sequence,
        content: directMessages.content,
        deletedAt: directMessages.deletedAt,
        attachmentCount: directMessages.attachmentCount,
        senderDisplayName: profiles.displayName,
      })
      .from(directMessages)
      .innerJoin(profiles, eq(profiles.userId, directMessages.senderId))
      .where(and(
        eq(directMessages.conversationId, conversationId),
        inArray(directMessages.id, replyIds),
      ));

    for (const target of targets) {
      previews.set(target.id, {
        id: target.id,
        sequence: target.sequence,
        senderDisplayName: target.senderDisplayName,
        excerpt: target.deletedAt === null ? previewExcerpt(target.content) : null,
        attachmentCount: target.deletedAt === null ? target.attachmentCount : 0,
      });
    }
  }

  const activeRows = rows.filter((row) => row.deletedAt === null);
  const attachmentsByMessage = await listMessageAttachments(
    tx,
    { conversationId },
    activeRows.map((row) => row.id),
  );

  return rows.map(({ replyToMessageId, ...message }) => ({
    ...message,
    createdAt: message.createdAt.toISOString(),
    editedAt: message.editedAt?.toISOString() ?? null,
    deletedAt: message.deletedAt?.toISOString() ?? null,
    replyTo: replyToMessageId ? previews.get(replyToMessageId) ?? null : null,
    attachments: attachmentsByMessage.get(message.id) ?? [],
  }));
}
