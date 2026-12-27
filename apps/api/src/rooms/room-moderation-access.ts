import { and, eq, inArray } from 'drizzle-orm';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomMembers } from '../database/schema.js';

// Call with the room locked. Moderators may act on ordinary members only.
export async function canModerateRoomTarget(
  query: Pick<ApplicationDatabase, 'select'>,
  room: { id: string; ownerId: string },
  actorId: string,
  targetId: string,
): Promise<boolean> {
  const members = await query.select({ userId: roomMembers.userId, role: roomMembers.role, isModerator: roomMembers.isModerator })
    .from(roomMembers).where(and(eq(roomMembers.roomId, room.id), inArray(roomMembers.userId, [actorId, targetId])));
  const actor = members.find((member) => member.userId === actorId);
  if (room.ownerId === actorId && actor?.role === 'owner') return true;
  const target = members.find((member) => member.userId === targetId);
  return Boolean(actor?.role === 'member' && actor.isModerator && target?.role === 'member' && !target.isModerator);
}
