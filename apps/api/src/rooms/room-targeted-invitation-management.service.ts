import { Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import {
  MAX_MANAGED_ROOM_TARGETED_INVITATIONS,
  type ManagedRoomTargetedInvitations,
} from '../../../../packages/contracts/room-managed-targeted-invitations.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { profiles, roomTargetedInvitations, users } from '../database/schema.js';
import { deleteRoomInvitationNotification } from '../notifications/notification-writer.js';
import { recordRoomActivity } from './room-activity-writer.js';
import { lockAndAuthorizeRoomInviteOwner } from './room-invite-owner-access.js';

@Injectable()
export class RoomTargetedInvitationManagementService {
  constructor(private readonly database: DatabaseService, private readonly limiter: AuthRateLimiter) {}

  async list(roomId: string, userId: string): Promise<ManagedRoomTargetedInvitations> {
    const rows = await this.database.db.transaction(async (tx) => {
      await lockAndAuthorizeRoomInviteOwner(tx, roomId, userId, 'share');
      return tx.select({
        id: roomTargetedInvitations.id,
        roomId: roomTargetedInvitations.roomId,
        recipientId: users.id,
        username: profiles.username,
        displayName: profiles.displayName,
        createdAt: roomTargetedInvitations.createdAt,
        expiresAt: roomTargetedInvitations.expiresAt,
      }).from(roomTargetedInvitations)
        .innerJoin(users, eq(users.id, roomTargetedInvitations.inviteeId))
        .innerJoin(profiles, eq(profiles.userId, users.id))
        .where(and(
          eq(roomTargetedInvitations.roomId, roomId),
          eq(roomTargetedInvitations.status, 'pending'),
          gt(roomTargetedInvitations.expiresAt, new Date()),
          isNull(users.deletedAt),
        ))
        .orderBy(desc(roomTargetedInvitations.createdAt), desc(roomTargetedInvitations.id))
        .limit(MAX_MANAGED_ROOM_TARGETED_INVITATIONS);
    });
    return { invitations: rows.map((row) => ({
      id: row.id, roomId: row.roomId,
      recipient: { id: row.recipientId, username: row.username, displayName: row.displayName },
      createdAt: row.createdAt.toISOString(), expiresAt: row.expiresAt.toISOString(),
    })) };
  }

  async revoke(roomId: string, userId: string, invitationId: string): Promise<void> {
    await this.limiter.consumeShared('room-targeted-invitation-revoke', userId, 60, 60_000);
    await this.database.db.transaction(async (tx) => {
      await lockAndAuthorizeRoomInviteOwner(tx, roomId, userId, 'update');
      const now = new Date();
      const [revoked] = await tx.update(roomTargetedInvitations)
        .set({ status: 'revoked', resolvedAt: now })
        .where(and(
          eq(roomTargetedInvitations.id, invitationId),
          eq(roomTargetedInvitations.roomId, roomId),
          eq(roomTargetedInvitations.status, 'pending'),
          gt(roomTargetedInvitations.expiresAt, now),
        )).returning({ recipientId: roomTargetedInvitations.inviteeId });
      if (!revoked) throw new NotFoundException('Invitation not found or no longer active.');
      await deleteRoomInvitationNotification(tx, revoked.recipientId, invitationId);
      await recordRoomActivity(tx, {
        roomId, type: 'invite_revoked', actorId: userId, subjectId: revoked.recipientId,
      });
    });
  }
}
