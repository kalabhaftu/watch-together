import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { and, eq, gte, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';
import { createOpaqueToken, hashOpaqueToken } from '../auth/crypto.js';
import { DatabaseService } from '../database/database.service.js';
import { roomInvites, roomMembers, rooms, users } from '../database/schema.js';
import { MAX_ROOM_MEMBERSHIPS_PER_USER } from './room-limits.js';
import { roomSummaryWith, type RoomSummary } from './room-summary.js';
import { RoomPasswordService, type RoomPasswordProof } from './room-password.service.js';
import { recordRoomActivity } from './room-activity-writer.js';
import { assertRoomJoinNotBanned } from './room-ban-access.js';

const MAX_ACTIVE_INVITES_PER_ROOM = 50;
const DEFAULT_INVITE_EXPIRY_MINUTES = 24 * 60;
const DEFAULT_INVITE_MAX_USES = 5;
const MAX_TRACKED_INVITE_OWNERS = 8_192;
const INVITE_CREATIONS_PER_OWNER_PER_HOUR = 30;

type InviteCreationBucket = { count: number; resetsAt: number };

export type CreateInviteInput = { expiresInMinutes?: number; maxUses?: number };

function inviteWebUrl(): URL {
  const configured = process.env.WEB_URL;
  if (!configured) throw new ServiceUnavailableException('Invite links are not configured.');

  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    throw new ServiceUnavailableException('Invite links are not configured.');
  }

  const development = process.env.NODE_ENV === 'development';
  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (
    (url.protocol !== 'https:' && !(development && localHost && url.protocol === 'http:')) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new ServiceUnavailableException('Invite links are not configured.');
  }
  return url;
}

@Injectable()
export class RoomInvitationsService {
  private readonly inviteCreationBuckets = new Map<string, InviteCreationBucket>();

  constructor(
    private readonly database: DatabaseService,
    private readonly passwords: RoomPasswordService,
  ) {}

  async createInvite(roomId: string, userId: string, input: CreateInviteInput) {
    const webUrl = inviteWebUrl();
    const rawToken = createOpaqueToken();
    const tokenHash = hashOpaqueToken(rawToken);
    const expiresInMinutes = input.expiresInMinutes ?? DEFAULT_INVITE_EXPIRY_MINUTES;
    const maxUses = input.maxUses ?? DEFAULT_INVITE_MAX_USES;
    if (!Number.isInteger(expiresInMinutes) || expiresInMinutes < 1 || expiresInMinutes > 7 * 24 * 60) {
      throw new BadRequestException('Invite expiry must be from 1 minute to 7 days.');
    }
    if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 50) {
      throw new BadRequestException('Invite use limit must be from 1 to 50.');
    }
    const invite = await this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ ownerId: rooms.ownerId, locked: rooms.locked })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room || room.ownerId !== userId) throw new NotFoundException('Room not found.');
      if (room.locked) {
        throw new ConflictException({ code: 'ROOM_LOCKED', message: 'Unlock the room before creating invitations.' });
      }

      const [creator] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!creator || creator.deletedAt) throw new NotFoundException('Account not found.');

      const now = new Date();
      this.consumeInviteCreation(userId, now.getTime());
      const expiresAt = new Date(now.getTime() + expiresInMinutes * 60_000);
      // Remove obsolete invite hashes while holding the room lock.
      await tx
        .delete(roomInvites)
        .where(
          and(
            eq(roomInvites.roomId, roomId),
            or(
              lte(roomInvites.expiresAt, now),
              isNotNull(roomInvites.revokedAt),
              gte(roomInvites.uses, roomInvites.maxUses),
            ),
          ),
        );

      const [activeInvites] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(roomInvites)
        .where(
          and(
            eq(roomInvites.roomId, roomId),
            isNull(roomInvites.revokedAt),
            sql`${roomInvites.expiresAt} > ${now}`,
            sql`${roomInvites.uses} < ${roomInvites.maxUses}`,
          ),
        );
      if ((activeInvites?.value ?? 0) >= MAX_ACTIVE_INVITES_PER_ROOM) {
        throw new ConflictException({
          code: 'INVITE_LIMIT_REACHED',
          message: 'This room has reached its active invite limit.',
        });
      }

      const [created] = await tx
        .insert(roomInvites)
        .values({ roomId, createdBy: userId, tokenHash, expiresAt, maxUses })
        .returning({ id: roomInvites.id, expiresAt: roomInvites.expiresAt });
      if (!created) throw new Error('Invite creation did not return an identifier');
      await recordRoomActivity(tx, { roomId, type: 'invite_created', actorId: userId });
      return created;
    });

    const inviteUrl = new URL('/join', webUrl);
    inviteUrl.hash = `invite=${rawToken}`;
    return {
      invite: {
        id: invite.id,
        expiresAt: invite.expiresAt,
        maxUses,
        uses: 0,
        inviteUrl: inviteUrl.toString(),
      },
    };
  }

  async joinWithInvite(userId: string, token: string, password?: string): Promise<RoomSummary> {
    let tokenHash: string;
    try {
      tokenHash = hashOpaqueToken(token);
    } catch {
      throw new NotFoundException('Invite not found or expired.');
    }

    const [candidate] = await this.database.db
      .select({
        roomId: roomInvites.roomId,
        revokedAt: roomInvites.revokedAt,
        expiresAt: roomInvites.expiresAt,
        maxUses: roomInvites.maxUses,
        uses: roomInvites.uses,
      })
      .from(roomInvites)
      .where(eq(roomInvites.tokenHash, tokenHash))
      .limit(1);
    if (!candidate) throw new NotFoundException('Invite not found or expired.');

    await assertRoomJoinNotBanned(this.database.db, candidate.roomId, userId);

    const [existingMembership] = await this.database.db
      .select({ userId: roomMembers.userId })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, candidate.roomId), eq(roomMembers.userId, userId)))
      .limit(1);
    const now = new Date();
    if (!existingMembership && (candidate.revokedAt || candidate.expiresAt <= now || candidate.uses >= candidate.maxUses)) {
      throw new NotFoundException('Invite not found or expired.');
    }
    const passwordProof: RoomPasswordProof = existingMembership
      ? { hashSnapshot: null }
      : await this.passwords.prepareJoin(userId, candidate.roomId, password);

    return this.database.db.transaction(async (tx) => {
      // Room-first lock order matches invite creation/pruning and member leave.
      const [room] = await tx
        .select({ id: rooms.id, locked: rooms.locked, maxMembers: rooms.maxMembers, passwordHash: rooms.passwordHash })
        .from(rooms)
        .where(eq(rooms.id, candidate.roomId))
        .for('update')
        .limit(1);
      if (!room) throw new NotFoundException('Invite not found or expired.');
      await assertRoomJoinNotBanned(tx, candidate.roomId, userId);

      // Lock the account before the invitation row. Account deletion also locks the
      // account before deleting invite rows, so redemption cannot hold the invite
      // while waiting on the account lock.
      const [joiningUser] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!joiningUser || joiningUser.deletedAt) throw new NotFoundException('Account not found.');

      const [invite] = await tx
        .select({
          id: roomInvites.id,
          roomId: roomInvites.roomId,
          maxUses: roomInvites.maxUses,
          uses: roomInvites.uses,
          expiresAt: roomInvites.expiresAt,
          revokedAt: roomInvites.revokedAt,
        })
        .from(roomInvites)
        .where(eq(roomInvites.tokenHash, tokenHash))
        .for('update')
        .limit(1);

      if (!invite || invite.roomId !== candidate.roomId) {
        throw new NotFoundException('Invite not found or expired.');
      }

      // An existing member's repeated redemption is idempotent and does not consume another use.
      const [existing] = await tx
        .select({ role: roomMembers.role })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, invite.roomId), eq(roomMembers.userId, userId)))
        .limit(1);
      if (existing) return roomSummaryWith(tx, invite.roomId, userId);

      const now = new Date();
      if (
        invite.revokedAt ||
        invite.expiresAt <= now ||
        invite.uses >= invite.maxUses
      ) {
        throw new NotFoundException('Invite not found or expired.');
      }
      if (room.locked) {
        throw new ConflictException({ code: 'ROOM_LOCKED', message: 'This room is locked and cannot accept new members.' });
      }
      this.passwords.assertPasswordUnchanged(room.passwordHash, passwordProof);

      const [membershipCount] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(roomMembers)
        .where(eq(roomMembers.userId, userId));
      if ((membershipCount?.value ?? 0) >= MAX_ROOM_MEMBERSHIPS_PER_USER) {
        throw new ConflictException({
          code: 'ROOM_MEMBERSHIP_LIMIT_REACHED',
          message: 'You have reached the room membership limit.',
        });
      }

      const [memberCount] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(roomMembers)
        .where(eq(roomMembers.roomId, invite.roomId));
      if ((memberCount?.value ?? 0) >= room.maxMembers) {
        throw new ConflictException({ code: 'ROOM_FULL', message: 'This room has reached its member limit.' });
      }

      const [membership] = await tx
        .insert(roomMembers)
        .values({ roomId: invite.roomId, userId, role: 'member' })
        .onConflictDoNothing()
        .returning({ userId: roomMembers.userId });

      if (!membership) {
        const [concurrentMembership] = await tx
          .select({ role: roomMembers.role })
          .from(roomMembers)
          .where(and(eq(roomMembers.roomId, invite.roomId), eq(roomMembers.userId, userId)))
          .limit(1);
        if (!concurrentMembership) throw new NotFoundException('Invite not found or expired.');
        return roomSummaryWith(tx, invite.roomId, userId);
      }

      await recordRoomActivity(tx, { roomId: invite.roomId, type: 'member_joined', actorId: userId });

      const [usedInvite] = await tx
        .update(roomInvites)
        .set({ uses: sql`${roomInvites.uses} + 1` })
        .where(
          and(
            eq(roomInvites.id, invite.id),
            isNull(roomInvites.revokedAt),
            sql`${roomInvites.uses} < ${roomInvites.maxUses}`,
            sql`${roomInvites.expiresAt} > ${new Date()}`,
          ),
        )
        .returning({ id: roomInvites.id });
      if (!usedInvite) throw new NotFoundException('Invite not found or expired.');
      await tx.update(rooms).set({ updatedAt: now }).where(eq(rooms.id, invite.roomId));
      return roomSummaryWith(tx, invite.roomId, userId);
    });
  }

  private consumeInviteCreation(userId: string, now: number): void {
    const existing = this.inviteCreationBuckets.get(userId);
    if (existing && existing.resetsAt > now) {
      if (existing.count >= INVITE_CREATIONS_PER_OWNER_PER_HOUR) {
        throw new HttpException('Try again later.', HttpStatus.TOO_MANY_REQUESTS);
      }
      existing.count += 1;
      return;
    }

    if (existing) this.inviteCreationBuckets.delete(userId);
    if (this.inviteCreationBuckets.size >= MAX_TRACKED_INVITE_OWNERS) {
      for (const [owner, bucket] of this.inviteCreationBuckets) {
        if (bucket.resetsAt <= now) this.inviteCreationBuckets.delete(owner);
      }
    }
    if (this.inviteCreationBuckets.size >= MAX_TRACKED_INVITE_OWNERS) {
      throw new HttpException('Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
    this.inviteCreationBuckets.set(userId, {
      count: 1,
      resetsAt: now + 60 * 60 * 1_000,
    });
  }
}
