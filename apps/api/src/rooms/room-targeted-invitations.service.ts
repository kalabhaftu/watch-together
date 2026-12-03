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
  roomBans,
  roomMembers,
  roomTargetedInvitations,
  rooms,
  userBlocks,
  users,
} from '../database/schema.js';
import {
  createRoomInvitationNotification,
  deleteRoomInvitationNotification,
} from '../notifications/notification-writer.js';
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
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(inArray(users.id, [inviterId, input.recipientId]))
        .orderBy(asc(users.id))
        .for('update');
      if (lockedUsers.length !== 2 || lockedUsers.some((account) => account.deletedAt)) {
        throw new NotFoundException('Friend not available.');
      }

      const [ban] = await tx
        .select({ userId: roomBans.userId })
        .from(roomBans)
        .where(and(eq(roomBans.roomId, input.roomId), eq(roomBans.userId, input.recipientId)))
        .limit(1);
      if (ban) throw new ConflictException('This account is banned from the room.');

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
}
