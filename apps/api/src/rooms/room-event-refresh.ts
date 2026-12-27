import { eq, max, or } from 'drizzle-orm';
import type { DatabaseService } from '../database/database.service.js';
import { profiles, roomMembers, roomMessages, rooms, userBlocks } from '../database/schema.js';
import { readPlayback } from './playback-query.js';
import { readQueueState } from './room-queue-data.js';
import type { RoomRelayEvent } from './room-event-redis.js';

// Read current state under the same room lock used by membership and playback mutations.
export async function refreshRoomRelay(database: DatabaseService, event: RoomRelayEvent | { kind: 'sync'; roomId: string }) {
  return database.db.transaction(async (tx) => {
    const [room] = await tx.select({ queueRevision: rooms.queueRevision }).from(rooms)
      .where(eq(rooms.id, event.roomId)).for('share').limit(1);
    if (!room) return null;
    const members = new Set((await tx.select({ id: roomMembers.userId }).from(roomMembers)
      .where(eq(roomMembers.roomId, event.roomId))).map((row) => row.id));
    const playback = event.kind === 'snapshot' || event.kind === 'sync' ? await readPlayback(tx, event.roomId) : null;
    const queue = event.kind === 'queue' || event.kind === 'sync' ? await readQueueState(tx, event.roomId, room.queueRevision) : null;
    const [message] = event.kind === 'sync'
      ? await tx.select({ sequence: max(roomMessages.sequence) }).from(roomMessages).where(eq(roomMessages.roomId, event.roomId))
      : [];
    const latestMessage = message?.sequence ?? 0;
    if (event.kind !== 'typing' || !members.has(event.userId)) return { members, playback, queue, latestMessage, typing: null };
    const [profile] = await tx.select({
      userId: profiles.userId, username: profiles.username, displayName: profiles.displayName,
      visible: profiles.showPresenceToFriends,
    }).from(profiles).where(eq(profiles.userId, event.userId)).limit(1);
    if (!profile?.visible) return { members, playback, queue, latestMessage, typing: null };
    const blocks = await tx.select({ blocker: userBlocks.blockerId, blocked: userBlocks.blockedId }).from(userBlocks)
      .where(or(eq(userBlocks.blockerId, event.userId), eq(userBlocks.blockedId, event.userId)));
    const excluded = new Set([event.userId]);
    for (const block of blocks) excluded.add(block.blocker === event.userId ? block.blocked : block.blocker);
    return {
      members, playback, queue, latestMessage,
      typing: { data: { userId: profile.userId, username: profile.username, displayName: profile.displayName, isTyping: event.isTyping }, excluded },
    };
  });
}
