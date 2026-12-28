import { Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gt, isNull, lt, or } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { roomInvites } from '../database/schema.js';
import { hasActiveInviteGuests } from './room-invite-guest-query.js';
import { recordRoomActivity } from './room-activity-writer.js';
import { lockAndAuthorizeRoomInviteOwner } from './room-invite-owner-access.js';

type RoomInviteView = {
  id: string;
  createdAt: Date;
  expiresAt: Date;
  maxUses: number;
  uses: number;
};

@Injectable()
export class RoomInviteManagementService {
  constructor(private readonly database: DatabaseService) {}

  async list(roomId: string, userId: string): Promise<RoomInviteView[]> {
    const invites = await this.listDetails(roomId, userId);
    return invites.map(({ allowGuests: _allowGuests, ...invite }) => invite);
  }

  async listDetails(roomId: string, userId: string): Promise<(RoomInviteView & { allowGuests: boolean })[]> {
    return this.database.db.transaction(async (tx) => {
      await lockAndAuthorizeRoomInviteOwner(tx, roomId, userId, 'share');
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
      await lockAndAuthorizeRoomInviteOwner(tx, roomId, userId, 'update');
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
