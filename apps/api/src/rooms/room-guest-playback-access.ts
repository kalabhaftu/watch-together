import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { hashOpaqueToken } from '../auth/crypto.js';
import type { ApplicationDatabase } from '../database/database.service.js';
import { roomGuestSessions, roomInvites, rooms } from '../database/schema.js';
import type { RoomPlaybackAccess } from './playback-room-access.js';

/** Recheck the grant while holding the room lock used for playback writes. */
export async function lockRoomForGuestPlayback(
  query: Pick<ApplicationDatabase, 'select'>,
  roomId: string,
  session: string | null,
): Promise<RoomPlaybackAccess> {
  if (!session || !/^[A-Za-z0-9_-]{43}$/.test(session)) {
    throw new UnauthorizedException('A guest invitation is required.');
  }
  const [room] = await query.select({
    id: rooms.id,
    ownerId: rooms.ownerId,
    queueRevision: rooms.queueRevision,
    memberPlaybackEnabled: rooms.memberPlaybackEnabled,
    friendsOnly: rooms.friendsOnly,
  }).from(rooms).where(eq(rooms.id, roomId)).for('update').limit(1);
  if (!room || room.friendsOnly) throw new UnauthorizedException('Guest access expired or was revoked.');
  const now = new Date();
  const [grant] = await query.select({ id: roomGuestSessions.inviteId })
    .from(roomGuestSessions)
    .innerJoin(roomInvites, eq(roomInvites.id, roomGuestSessions.inviteId))
    .where(and(
      eq(roomGuestSessions.tokenHash, hashOpaqueToken(session)),
      eq(roomInvites.roomId, roomId),
      eq(roomInvites.allowGuests, true),
      isNull(roomInvites.revokedAt),
      gt(roomInvites.expiresAt, now),
      gt(roomGuestSessions.expiresAt, now),
    )).limit(1);
  if (!grant) throw new UnauthorizedException('Guest access expired or was revoked.');
  if (!room.memberPlaybackEnabled) throw new ForbiddenException('The host has disabled guest playback controls.');
  return { id: room.id, ownerId: room.ownerId, queueRevision: room.queueRevision, memberPlaybackEnabled: room.memberPlaybackEnabled };
}
