import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, desc, eq, gt, inArray, lte, or, sql } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import {
  friendships,
  profiles,
  roomMembers,
  roomTargetedInvitations,
  rooms,
  userBlocks,
  users,
} from '../database/schema.js';
import {
  createRoomInvitationNotification,
  deleteRoomInvitationNotification,
  type NotificationTransaction,
} from '../notifications/notification-writer.js';
import { MAX_ROOM_MEMBERSHIPS_PER_USER } from './room-limits.js';
import { roomSummaryWith, type RoomRole, type RoomSummary } from './room-summary.js';
import { RoomPasswordService, type RoomPasswordProof } from './room-password.service.js';
import { recordRoomActivity } from './room-activity-writer.js';

const INVITATION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1_000;
const MAX_ACTIVE_INVITATIONS_PER_ROOM = 50;
const MAX_ACTIVE_INVITATIONS_PER_INVITER = 100;
const MAX_ACTIVE_INCOMING_INVITATIONS = 100;
const MAX_INCOMING_INVITATIONS = 100;
const INVITATIONS_PER_INVITER_PER_HOUR = 30;

export type CreateRoomTargetedInvitationInput = {
  roomId: string;
  recipientId: string;
};

export type RoomTargetedInvitationView = {
  id: string;
  roomId: string;
  roomName: string;
  roomLocked: boolean;
  passwordProtected: boolean;
  inviter: { id: string; username: string; displayName: string };
  createdAt: string;
  expiresAt: string;
};

export type CreatedRoomTargetedInvitation = {
  invitation: {
    id: string;
    roomId: string;
    roomName: string;
    recipientId: string;
    expiresAt: string;
  };
};

@Injectable()
export class RoomTargetedInvitationsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly passwords: RoomPasswordService,
  ) {}

  async create(
    inviterId: string,
    input: CreateRoomTargetedInvitationInput,
  ): Promise<CreatedRoomTargetedInvitation> {
    if (inviterId === input.recipientId) throw new NotFoundException('Friend not available.');
    const now = new Date();

    const invitation = await this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ id: rooms.id, ownerId: rooms.ownerId, name: rooms.name, locked: rooms.locked })
        .from(rooms)
        .where(eq(rooms.id, input.roomId))
        .for('update')
        .limit(1);
      if (!room || room.ownerId !== inviterId) throw new NotFoundException('Room not found.');
      if (room.locked) {
        throw new ConflictException({ code: 'ROOM_LOCKED', message: 'Unlock the room before creating invitations.' });
      }

      const lockedUsers = await tx
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.id, [inviterId, input.recipientId]))
        .orderBy(asc(users.id))
        .for('update');
      if (lockedUsers.length !== 2) throw new NotFoundException('Friend not available.');

      const [friendship] = await tx
        .select({ userOneId: friendships.userOneId })
        .from(friendships)
        .where(or(
          and(eq(friendships.userOneId, inviterId), eq(friendships.userTwoId, input.recipientId)),
          and(eq(friendships.userOneId, input.recipientId), eq(friendships.userTwoId, inviterId)),
        ))
        .limit(1);
      if (!friendship) throw new NotFoundException('Friend not available.');

      const [blocked] = await tx
        .select({ blockerId: userBlocks.blockerId })
        .from(userBlocks)
        .where(or(
          and(eq(userBlocks.blockerId, inviterId), eq(userBlocks.blockedId, input.recipientId)),
          and(eq(userBlocks.blockerId, input.recipientId), eq(userBlocks.blockedId, inviterId)),
        ))
        .limit(1);
      if (blocked) throw new NotFoundException('Friend not available.');

      const [member] = await tx
        .select({ userId: roomMembers.userId })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.userId, input.recipientId)))
        .limit(1);
      if (member) throw new ConflictException('That friend is already in the room.');

      // Expired rows no longer reserve the pending unique key or leave stale alerts behind.
      const expired = await tx
        .update(roomTargetedInvitations)
        .set({ status: 'expired', resolvedAt: now })
        .where(and(
          eq(roomTargetedInvitations.roomId, input.roomId),
          eq(roomTargetedInvitations.inviteeId, input.recipientId),
          eq(roomTargetedInvitations.status, 'pending'),
          lte(roomTargetedInvitations.expiresAt, now),
        ))
        .returning({ id: roomTargetedInvitations.id });
      for (const row of expired) {
        await deleteRoomInvitationNotification(tx, input.recipientId, row.id);
      }

      const [duplicate] = await tx
        .select({ id: roomTargetedInvitations.id })
        .from(roomTargetedInvitations)
        .where(and(
          eq(roomTargetedInvitations.roomId, input.roomId),
          eq(roomTargetedInvitations.inviteeId, input.recipientId),
          eq(roomTargetedInvitations.status, 'pending'),
          gt(roomTargetedInvitations.expiresAt, now),
        ))
        .limit(1);
      if (duplicate) throw new ConflictException('An invitation is already pending for that friend.');

      const [roomInvitations] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(roomTargetedInvitations)
        .where(and(
          eq(roomTargetedInvitations.roomId, input.roomId),
          eq(roomTargetedInvitations.status, 'pending'),
          gt(roomTargetedInvitations.expiresAt, now),
        ));
      if ((roomInvitations?.count ?? 0) >= MAX_ACTIVE_INVITATIONS_PER_ROOM) {
        throw new ConflictException({
          code: 'ROOM_INVITATION_LIMIT_REACHED',
          message: 'This room has reached its pending invitation limit.',
        });
      }

      const [incomingInvitations] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(roomTargetedInvitations)
        .where(and(
          eq(roomTargetedInvitations.inviteeId, input.recipientId),
          eq(roomTargetedInvitations.status, 'pending'),
          gt(roomTargetedInvitations.expiresAt, now),
        ));
      if ((incomingInvitations?.count ?? 0) >= MAX_ACTIVE_INCOMING_INVITATIONS) {
        throw new ConflictException({
          code: 'USER_INCOMING_INVITATION_LIMIT_REACHED',
          message: 'That friend has reached the pending room invitation limit.',
        });
      }

      const [inviterInvitations] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(roomTargetedInvitations)
        .where(and(
          eq(roomTargetedInvitations.inviterId, inviterId),
          eq(roomTargetedInvitations.status, 'pending'),
          gt(roomTargetedInvitations.expiresAt, now),
        ));
      if ((inviterInvitations?.count ?? 0) >= MAX_ACTIVE_INVITATIONS_PER_INVITER) {
        throw new ConflictException({
          code: 'USER_INVITATION_LIMIT_REACHED',
          message: 'You have reached the pending room invitation limit.',
        });
      }

      this.rateLimiter.consume(
        'room-targeted-invitation-create',
        inviterId,
        INVITATIONS_PER_INVITER_PER_HOUR,
        60 * 60_000,
      );
      const expiresAt = new Date(now.getTime() + INVITATION_LIFETIME_MS);
      const [created] = await tx
        .insert(roomTargetedInvitations)
        .values({ roomId: input.roomId, inviterId, inviteeId: input.recipientId, expiresAt })
        .returning({ id: roomTargetedInvitations.id, expiresAt: roomTargetedInvitations.expiresAt });
      if (!created) throw new Error('Room invitation creation did not return an identifier.');

      await recordRoomActivity(tx, {
        roomId: input.roomId,
        type: 'targeted_invite_created',
        actorId: inviterId,
        subjectId: input.recipientId,
      });
      await createRoomInvitationNotification(tx, input.recipientId, created.id, inviterId);
      return {
        id: created.id,
        roomId: room.id,
        roomName: room.name,
        recipientId: input.recipientId,
        expiresAt: created.expiresAt.toISOString(),
      };
    });

    return { invitation };
  }

  async listIncoming(inviteeId: string): Promise<{ invitations: RoomTargetedInvitationView[] }> {
    const invitations = await this.database.db.transaction(async (tx) => {
      const now = new Date();
      const expired = await tx
        .update(roomTargetedInvitations)
        .set({ status: 'expired', resolvedAt: now })
        .where(and(
          eq(roomTargetedInvitations.inviteeId, inviteeId),
          eq(roomTargetedInvitations.status, 'pending'),
          lte(roomTargetedInvitations.expiresAt, now),
        ))
        .returning({ id: roomTargetedInvitations.id });
      for (const row of expired) {
        await deleteRoomInvitationNotification(tx, inviteeId, row.id);
      }

      return tx
        .select({
          id: roomTargetedInvitations.id,
          roomId: rooms.id,
          roomName: rooms.name,
          roomLocked: rooms.locked,
          passwordProtected: sql<boolean>`${rooms.passwordHash} IS NOT NULL`,
          inviterId: users.id,
          inviterUsername: profiles.username,
          inviterDisplayName: profiles.displayName,
          createdAt: roomTargetedInvitations.createdAt,
          expiresAt: roomTargetedInvitations.expiresAt,
        })
        .from(roomTargetedInvitations)
        .innerJoin(rooms, eq(rooms.id, roomTargetedInvitations.roomId))
        .innerJoin(users, eq(users.id, roomTargetedInvitations.inviterId))
        .innerJoin(profiles, eq(profiles.userId, roomTargetedInvitations.inviterId))
        .where(and(
          eq(roomTargetedInvitations.inviteeId, inviteeId),
          eq(roomTargetedInvitations.status, 'pending'),
          gt(roomTargetedInvitations.expiresAt, now),
        ))
        .orderBy(desc(roomTargetedInvitations.createdAt), desc(roomTargetedInvitations.id))
        .limit(MAX_INCOMING_INVITATIONS);
    });

    return {
      invitations: invitations.map((invitation) => ({
        id: invitation.id,
        roomId: invitation.roomId,
        roomName: invitation.roomName,
        roomLocked: invitation.roomLocked,
        passwordProtected: invitation.passwordProtected,
        inviter: {
          id: invitation.inviterId,
          username: invitation.inviterUsername,
          displayName: invitation.inviterDisplayName,
        },
        createdAt: invitation.createdAt.toISOString(),
        expiresAt: invitation.expiresAt.toISOString(),
      })),
    };
  }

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

    const room = await this.database.db.transaction(async (tx) => {
      // Lock the room before the sorted account pair, then lock the invitation row.
      // BlocksService takes the account pair before revoking these rows, so keeping
      // users ahead of this invitation row avoids a user/invitation lock cycle.
      const [roomRow] = await tx
        .select({
          id: rooms.id,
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
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.id, [candidate.inviterId, inviteeId]))
        .orderBy(asc(users.id))
        .for('update');
      if (lockedUsers.length !== 2) throw new NotFoundException('Room invitation not found or expired.');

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

      const [existingMembership] = await tx
        .select({ role: roomMembers.role })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, invitation.roomId), eq(roomMembers.userId, inviteeId)))
        .limit(1);
      if (existingMembership) {
        await this.resolve(tx, invitation.id, inviteeId, 'accepted', now);
        return roomSummaryWith(tx, invitation.roomId, existingMembership.role as RoomRole);
      }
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

      const [memberCount] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(roomMembers)
        .where(eq(roomMembers.roomId, invitation.roomId));
      if ((memberCount?.value ?? 0) >= roomRow.maxMembers) {
        throw new ConflictException({ code: 'ROOM_FULL', message: 'This room has reached its member limit.' });
      }

      const [membership] = await tx
        .insert(roomMembers)
        .values({ roomId: invitation.roomId, userId: inviteeId, role: 'member' })
        .onConflictDoNothing()
        .returning({ userId: roomMembers.userId });
      if (!membership) throw new ConflictException('You already joined this room.');

      await recordRoomActivity(tx, { roomId: invitation.roomId, type: 'member_joined', actorId: inviteeId });
      await tx.update(rooms).set({ updatedAt: now }).where(eq(rooms.id, invitation.roomId));
      await this.resolve(tx, invitation.id, inviteeId, 'accepted', now);
      return roomSummaryWith(tx, invitation.roomId, 'member');
    });

    if (!room) throw new NotFoundException('Room invitation not found or expired.');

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
