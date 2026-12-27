import { UnauthorizedException } from '@nestjs/common';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { hashOpaqueToken } from '../auth/crypto.js';
import { roomGuestSessions, roomInvites, rooms } from '../database/schema.js';

/** Shared authorization for every read using an anonymous room invitation. */
export function guestRoomAccess(roomId: string, session: string | null, now = new Date()) {
  if (!session || !/^[A-Za-z0-9_-]{43}$/.test(session)) {
    throw new UnauthorizedException('A guest invitation is required.');
  }
  return and(
    eq(roomGuestSessions.tokenHash, hashOpaqueToken(session)), eq(rooms.id, roomId),
    eq(roomInvites.allowGuests, true), eq(rooms.friendsOnly, false), isNull(roomInvites.revokedAt),
    gt(roomInvites.expiresAt, now), gt(roomGuestSessions.expiresAt, now),
  );
}
