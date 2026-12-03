import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import { profiles, roomMembers, userBlocks } from '../database/schema.js';
import {
  createRoomMentionNotification,
  type NotificationTransaction,
} from '../notifications/notification-writer.js';

export const MAX_ROOM_MENTIONS_PER_MESSAGE = 10;

const ROOM_MENTION_PATTERN = /(?:^|[^A-Za-z0-9_])@([A-Za-z0-9_]{3,24})(?![A-Za-z0-9_])/g;

export function roomMentionUsernames(content: string): string[] {
  const usernames = new Set<string>();
  for (const match of content.matchAll(ROOM_MENTION_PATTERN)) {
    const username = match[1]?.toLowerCase();
    if (username) usernames.add(username);
    if (usernames.size >= MAX_ROOM_MENTIONS_PER_MESSAGE) break;
  }
  return [...usernames];
}

export async function notifyRoomMentions(
  tx: NotificationTransaction,
  roomId: string,
  senderId: string,
  content: string,
  excludedRecipientIds: readonly string[] = [],
): Promise<void> {
  const usernames = roomMentionUsernames(content);
  if (usernames.length === 0) return;
  const excluded = new Set(excludedRecipientIds);
  const recipients = await roomMentionRecipients(tx, roomId, senderId, usernames);
  for (const recipientId of recipients) {
    if (!excluded.has(recipientId)) {
      await createRoomMentionNotification(tx, recipientId, roomId, senderId);
    }
  }
}

export async function roomMentionRecipients(
  tx: NotificationTransaction,
  roomId: string,
  senderId: string,
  content: string | readonly string[],
): Promise<string[]> {
  const usernames = typeof content === 'string' ? roomMentionUsernames(content) : [...content];
  if (usernames.length === 0) return [];

  const recipients = await tx
    .select({ userId: roomMembers.userId })
    .from(roomMembers)
    .innerJoin(profiles, eq(profiles.userId, roomMembers.userId))
    .where(and(
      eq(roomMembers.roomId, roomId),
      ne(roomMembers.userId, senderId),
      inArray(sql<string>`lower(${profiles.username})`, usernames),
      sql`NOT EXISTS (
        SELECT 1 FROM ${userBlocks} blocked_pair
        WHERE (blocked_pair.blocker_id = ${senderId} AND blocked_pair.blocked_id = ${roomMembers.userId})
           OR (blocked_pair.blocker_id = ${roomMembers.userId} AND blocked_pair.blocked_id = ${senderId})
      )`,
    ));

  return recipients.map((recipient) => recipient.userId);
}
