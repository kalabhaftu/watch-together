import { and, eq, inArray } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { profiles, roomMessages } from '../database/schema.js';
import type { RoomMessageReplyPreview } from '../../../../packages/contracts/room-messages.js';
import type { RoomMessageView, StoredRoomMessageView } from './room-message-types.js';
import { roomMessageVisibleToUser } from './room-message-visibility.js';
import { listMessageAttachments } from '../message-attachments/message-attachment-message-links.js';

type RoomMessageTransaction = Parameters<Parameters<ApplicationDatabase['transaction']>[0]>[0];
const REPLY_EXCERPT_CODE_POINTS = 160;

function previewExcerpt(content: string): string {
  const characters = Array.from(content);
  return characters.length <= REPLY_EXCERPT_CODE_POINTS
    ? content
    : `${characters.slice(0, REPLY_EXCERPT_CODE_POINTS - 1).join('')}…`;
}

/** Adds a short, current-visibility preview without returning the stored target ID. */
export async function attachRoomMessageReplyPreviews(
  tx: RoomMessageTransaction,
  userId: string,
  roomId: string,
  rows: readonly StoredRoomMessageView[],
): Promise<RoomMessageView[]> {
  const replyIds = [...new Set(rows.flatMap((row) => row.replyToMessageId ? [row.replyToMessageId] : []))];
  const previews = new Map<string, RoomMessageReplyPreview>();

  if (replyIds.length > 0) {
    const targets = await tx
      .select({
        id: roomMessages.id,
        sequence: roomMessages.sequence,
        content: roomMessages.content,
        deletedAt: roomMessages.deletedAt,
        attachmentCount: roomMessages.attachmentCount,
        senderDisplayName: profiles.displayName,
      })
      .from(roomMessages)
      .innerJoin(profiles, eq(profiles.userId, roomMessages.userId))
      .where(and(
        eq(roomMessages.roomId, roomId),
        inArray(roomMessages.id, replyIds),
        roomMessageVisibleToUser(userId),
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

  const attachmentLists = await listMessageAttachments(
    tx,
    { roomId },
    rows.filter((row) => row.deletedAt === null).map((row) => row.id),
  );

  return rows.map(({ replyToMessageId, ...message }) => ({
    ...message,
    replyTo: replyToMessageId ? previews.get(replyToMessageId) ?? null : null,
    attachments: message.deletedAt === null ? attachmentLists.get(message.id) ?? [] : [],
  }));
}
