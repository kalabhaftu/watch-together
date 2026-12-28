import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { messageAttachments, roomMessagePins, roomMessageReactions, roomMessages } from '../database/schema.js';
import { roomMessagePlaybackTimes } from '../database/room-message-playback-times.schema.js';

type Transaction = Parameters<Parameters<ApplicationDatabase['transaction']>[0]>[0];

/** Call after locking the room. Preserve message sequence and schedule attachment cleanup. */
export async function softDeleteRoomMessages(tx: Transaction, roomId: string, ids: string[], now: Date): Promise<number> {
  if (!ids.length) return 0;
  const deleted = await tx.update(roomMessages).set({ content: '', deletedAt: now, attachmentCount: 0 })
    .where(and(eq(roomMessages.roomId, roomId), inArray(roomMessages.id, ids), isNull(roomMessages.deletedAt)))
    .returning({ id: roomMessages.id });
  const deletedIds = deleted.map((row) => row.id);
  if (!deletedIds.length) return 0;
  await tx.update(messageAttachments).set({ status: 'cleanup_pending' }).where(and(
    eq(messageAttachments.roomId, roomId), inArray(messageAttachments.roomMessageId, deletedIds),
    eq(messageAttachments.status, 'attached'),
  ));
  await tx.delete(roomMessagePins).where(and(eq(roomMessagePins.roomId, roomId), inArray(roomMessagePins.messageId, deletedIds)));
  await tx.delete(roomMessageReactions).where(inArray(roomMessageReactions.messageId, deletedIds));
  await tx.delete(roomMessagePlaybackTimes).where(inArray(roomMessagePlaybackTimes.messageId, deletedIds));
  return deletedIds.length;
}
