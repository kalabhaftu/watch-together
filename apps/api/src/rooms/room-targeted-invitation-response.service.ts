import { countOccupiedRoomSeats } from './room-seat-count.js';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, inArray, or, sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { roomMembers, roomTargetedInvitations, rooms, userBlocks, users } from '../database/schema.js';
import {
  deleteRoomInvitationNotification,
  type NotificationTransaction,
} from '../notifications/notification-writer.js';
import { MAX_ROOM_MEMBERSHIPS_PER_USER } from './room-limits.js';
import { recordRoomActivity } from './room-activity-writer.js';
import { RoomPasswordService, type RoomPasswordProof } from './room-password.service.js';
import { roomSummaryWith, type RoomSummary } from './room-summary.js';
import { assertRoomJoinNotBanned } from './room-ban-access.js';
import { assertRoomAcceptsNewJoins } from './room-platform-join-access.js';
import { assertRoomFriendJoin } from './room-friends-join-access.js';
import { RoomEventHub } from './room-event-hub.js';

@Injectable()
export class RoomTargetedInvitationResponseService {
  constructor(
    private readonly database: DatabaseService,
    private readonly passwords: RoomPasswordService,
    private readonly events: RoomEventHub,
  ) {}

  async accept(inviteeId: string, invitationId: string, password?: string): Promise<{ room: RoomSummary }> {
    const [candidate] = await this.database.db
      .select({
        roomId: roomTargetedInvitations.roomId,
        inviterId: roomTargetedInvitations.inviterId,
        status: roomTargetedInvitations.status,
        expiresAt: roomTargetedInvitations.expiresAt,
        locked: rooms.locked,
      })
      .from(roomTargetedInvitations)
      .innerJoin(rooms, eq(rooms.id, roomTargetedInvitations.roomId))
      .where(and(eq(roomTargetedInvitations.id, invitationId), eq(roomTargetedInvitations.inviteeId, inviteeId)))
      .limit(1);
    if (!candidate) throw new NotFoundException('Room invitation not found or expired.');

    if (candidate.status === 'pending' && candidate.expiresAt > new Date()) {
      await assertRoomJoinNotBanned(this.database.db, candidate.roomId, inviteeId);
    }

    let passwordProof: RoomPasswordProof = { hashSnapshot: null };
    if (candidate.status === 'pending' && candidate.expiresAt > new Date() && !candidate.locked) {
      const [blocked] = await this.database.db
        .select({ blockerId: userBlocks.blockerId })
        .from(userBlocks)
        .where(or(
          and(eq(userBlocks.blockerId, candidate.inviterId), eq(userBlocks.blockedId, inviteeId)),
          and(eq(userBlocks.blockerId, inviteeId), eq(userBlocks.blockedId, candidate.inviterId)),
        ))
        .limit(1);
      if (!blocked) passwordProof = await this.passwords.prepareJoin(inviteeId, candidate.roomId, password);
    }

    let membershipAdded = false;
    const room = await this.database.db.transaction(async (tx) => {
      // Lock the room before the sorted account pair, then lock the invitation row.
      // BlocksService takes the account pair before revoking these rows, so keeping
      // users ahead of this invitation row avoids a user/invitation lock cycle.
      const [roomRow] = await tx
        .select({
          id: rooms.id,
          ownerId: rooms.ownerId,
          friendsOnly: rooms.friendsOnly,
          locked: rooms.locked,
          maxMembers: rooms.maxMembers,
          passwordHash: rooms.passwordHash,
        })
        .from(rooms)
        .where(eq(rooms.id, candidate.roomId))
        .for('update')
        .limit(1);
      if (!roomRow) throw new NotFoundException('Room invitation not found or expired.');

      const lockedUsers = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(inArray(users.id, [candidate.inviterId, inviteeId]))
        .orderBy(asc(users.id))
        .for('update');
      if (lockedUsers.length !== 2 || lockedUsers.some((account) => account.deletedAt)) {
        throw new NotFoundException('Room invitation not found or expired.');
      }

      const [invitation] = await tx
        .select({
          id: roomTargetedInvitations.id,
          roomId: roomTargetedInvitations.roomId,
          inviterId: roomTargetedInvitations.inviterId,
          inviteeId: roomTargetedInvitations.inviteeId,
          status: roomTargetedInvitations.status,
          expiresAt: roomTargetedInvitations.expiresAt,
        })
        .from(roomTargetedInvitations)
        .where(eq(roomTargetedInvitations.id, invitationId))
        .for('update')
        .limit(1);
      const now = new Date();
      if (
        !invitation ||
        invitation.roomId !== candidate.roomId ||
        invitation.inviterId !== candidate.inviterId ||
        invitation.inviteeId !== inviteeId
      ) {
        throw new NotFoundException('Room invitation not found or expired.');
      }

      if (invitation.status !== 'pending') {
        await deleteRoomInvitationNotification(tx, inviteeId, invitation.id);
        return null;
      }
      if (invitation.expiresAt <= now) {
        await tx
          .update(roomTargetedInvitations)
          .set({ status: 'expired', resolvedAt: now })
          .where(and(
            eq(roomTargetedInvitations.id, invitation.id),
            eq(roomTargetedInvitations.inviteeId, inviteeId),
            eq(roomTargetedInvitations.status, 'pending'),
          ));
        await deleteRoomInvitationNotification(tx, inviteeId, invitation.id);
        return null;
      }

      const [blocked] = await tx
        .select({ blockerId: userBlocks.blockerId })
        .from(userBlocks)
        .where(or(
          and(eq(userBlocks.blockerId, invitation.inviterId), eq(userBlocks.blockedId, inviteeId)),
          and(eq(userBlocks.blockerId, inviteeId), eq(userBlocks.blockedId, invitation.inviterId)),
        ))
        .limit(1);
      if (blocked) throw new NotFoundException('Room invitation not found or expired.');

      await assertRoomJoinNotBanned(tx, invitation.roomId, inviteeId);

      const [existingMembership] = await tx
        .select({ role: roomMembers.role })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, invitation.roomId), eq(roomMembers.userId, inviteeId)))
        .limit(1);
      if (existingMembership) {
        await this.resolve(tx, invitation.id, inviteeId, 'accepted', now);
        return roomSummaryWith(tx, invitation.roomId, inviteeId);
      }
      await assertRoomAcceptsNewJoins(tx, invitation.roomId);
      await assertRoomFriendJoin(tx, roomRow, inviteeId);
      if (roomRow.locked) {
        throw new ConflictException({ code: 'ROOM_LOCKED', message: 'This room is locked and cannot accept new members.' });
      }
      this.passwords.assertPasswordUnchanged(roomRow.passwordHash, passwordProof);

      const [membershipCount] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(roomMembers)
        .where(eq(roomMembers.userId, inviteeId));
      if ((membershipCount?.value ?? 0) >= MAX_ROOM_MEMBERSHIPS_PER_USER) {
        throw new ConflictException({
          code: 'ROOM_MEMBERSHIP_LIMIT_REACHED',
          message: 'You have reached the room membership limit.',
        });
      }

      const memberCount = await countOccupiedRoomSeats(tx, roomRow.id);
      if (memberCount >= roomRow.maxMembers) {
        throw new ConflictException({ code: 'ROOM_FULL', message: 'This room has reached its member limit.' });
      }

      const [membership] = await tx
        .insert(roomMembers)
          .values(newRoomMembership(invitation.roomId, inviteeId))
        .onConflictDoNothing()
        .returning({ userId: roomMembers.userId });
      if (!membership) throw new ConflictException('You already joined this room.');

      membershipAdded = true;

      await recordRoomActivity(tx, { roomId: invitation.roomId, type: 'member_joined', actorId: inviteeId });
      await tx.update(rooms).set({ updatedAt: now }).where(eq(rooms.id, invitation.roomId));
      await this.resolve(tx, invitation.id, inviteeId, 'accepted', now);
      return roomSummaryWith(tx, invitation.roomId, inviteeId);
    });

    if (!room) throw new NotFoundException('Room invitation not found or expired.');
    if (membershipAdded) this.events.publishMembers(candidate.roomId);

    return { room };
  }

  async decline(inviteeId: string, invitationId: string): Promise<{ updated: true }> {
    await this.database.db.transaction(async (tx) => {
      const [invitation] = await tx
        .select({
          id: roomTargetedInvitations.id,
          status: roomTargetedInvitations.status,
          expiresAt: roomTargetedInvitations.expiresAt,
        })
        .from(roomTargetedInvitations)
        .where(and(
          eq(roomTargetedInvitations.id, invitationId),
          eq(roomTargetedInvitations.inviteeId, inviteeId),
        ))
        .for('update')
        .limit(1);
      if (!invitation) throw new NotFoundException('Room invitation not found or expired.');
      if (invitation.status === 'pending') {
        const now = new Date();
        await tx
          .update(roomTargetedInvitations)
          .set({ status: invitation.expiresAt <= now ? 'expired' : 'declined', resolvedAt: now })
          .where(and(
            eq(roomTargetedInvitations.id, invitation.id),
            eq(roomTargetedInvitations.inviteeId, inviteeId),
            eq(roomTargetedInvitations.status, 'pending'),
          ));
      }
      await deleteRoomInvitationNotification(tx, inviteeId, invitation.id);
    });
    return { updated: true };
  }

  private async resolve(
    tx: NotificationTransaction,
    invitationId: string,
    inviteeId: string,
    status: 'accepted' | 'declined',
    at: Date,
  ): Promise<void> {
    await tx
      .update(roomTargetedInvitations)
      .set({ status, resolvedAt: at })
      .where(and(
        eq(roomTargetedInvitations.id, invitationId),
        eq(roomTargetedInvitations.inviteeId, inviteeId),
        eq(roomTargetedInvitations.status, 'pending'),
      ));
    await deleteRoomInvitationNotification(tx, inviteeId, invitationId);
  }
}
import { newRoomMembership } from './room-membership-insert.js';
