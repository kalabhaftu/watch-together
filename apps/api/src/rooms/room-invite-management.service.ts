import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gt, isNull, lt, or } from 'drizzle-orm';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { roomInvites, roomMembers, rooms } from '../database/schema.js';
import { hasActiveInviteGuests } from './room-invite-guest-query.js';
import { recordRoomActivity } from './room-activity-writer.js';

type RoomInviteView = {
  id: string;
  createdAt: Date;
  expiresAt: Date;
  maxUses: number;
  uses: number;
};

async function lockAndAuthorizeOwner(
  tx: Pick<ApplicationDatabase, 'select'>,
  roomId: string,
  userId: string,
  mode: 'share' | 'update',
): Promise<void> {
  const [room] = await tx
    .select({ ownerId: rooms.ownerId })
    .from(rooms)
    .where(eq(rooms.id, roomId))
    .for(mode)
    .limit(1);
  if (!room) throw new NotFoundException('Room not found.');

  const [membership] = await tx
    .select({ role: roomMembers.role })
    .from(roomMembers)
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
    .limit(1);
  if (!membership) throw new NotFoundException('Room not found.');
  if (room.ownerId !== userId || membership.role !== 'owner') {
    throw new ForbiddenException('Only the room owner can manage invitation links.');
  }
}

@Injectable()
export class RoomInviteManagementService {
  constructor(private readonly database: DatabaseService) {}

  async list(roomId: string, userId: string): Promise<RoomInviteView[]> {
    const invites = await this.listDetails(roomId, userId);
    return invites.map(({ allowGuests: _allowGuests, ...invite }) => invite);
  }

  async listDetails(roomId: string, userId: string): Promise<(RoomInviteView & { allowGuests: boolean })[]> {
    return this.database.db.transaction(async (tx) => {
      await lockAndAuthorizeOwner(tx, roomId, userId, 'share');
      const now = new Date();
      return tx
        .select({
          id: roomInvites.id,
          createdAt: roomInvites.createdAt,
          expiresAt: roomInvites.expiresAt,
          maxUses: roomInvites.maxUses,
          uses: roomInvites.uses,
          allowGuests: roomInvites.allowGuests,
        })
        .from(roomInvites)
        .where(and(
          eq(roomInvites.roomId, roomId),
          isNull(roomInvites.revokedAt),
          gt(roomInvites.expiresAt, now),
          or(lt(roomInvites.uses, roomInvites.maxUses), hasActiveInviteGuests(now)),
        ))
        .orderBy(desc(roomInvites.createdAt), desc(roomInvites.id))
        .limit(50);
    });
  }

  async revoke(roomId: string, userId: string, inviteId: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      await lockAndAuthorizeOwner(tx, roomId, userId, 'update');
      const now = new Date();
      const [revoked] = await tx
        .update(roomInvites)
        .set({ revokedAt: now })
        .where(and(
          eq(roomInvites.id, inviteId),
          eq(roomInvites.roomId, roomId),
          isNull(roomInvites.revokedAt),
          gt(roomInvites.expiresAt, now),
          or(lt(roomInvites.uses, roomInvites.maxUses), hasActiveInviteGuests(now)),
        ))
        .returning({ id: roomInvites.id });
      if (!revoked) throw new NotFoundException('Invite not found or no longer active.');
      await recordRoomActivity(tx, { roomId, type: 'invite_revoked', actorId: userId });
    });
  }
}
