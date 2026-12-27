import { ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { and, eq, gt, isNull, lte, sql } from 'drizzle-orm';
import { createOpaqueToken, hashOpaqueToken } from '../auth/crypto.js';
import { hashRoomInviteToken } from './room-invite-token.js';
import { RoomInviteAttemptLimiter } from './room-invite-attempt-limiter.js';
import { AuthService } from '../auth/auth.service.js';
import { DatabaseService } from '../database/database.service.js';
import { roomCovers, roomGuestSessions, roomInvites, roomMembers, roomPlayback, rooms, users } from '../database/schema.js';
import { RoomPasswordService } from './room-password.service.js';
import { RoomPasswordAttemptLimiter } from './room-password-attempt-limiter.js';
import { playbackView } from './playback-query.js';
import { isRoomMediaPlaybackUrl } from './room-media-url.js';
import { youtubeVideoIdFromUrl, youtubeWatchUrlFromVideoId } from '../../../../packages/contracts/youtube-playback.js';
import { YouTubePlaybackEligibilityService } from './youtube-playback-eligibility.service.js';
import { countOccupiedRoomSeats } from './room-seat-count.js';
import { MAX_ROOM_MEMBERSHIPS_PER_USER } from './room-limits.js';
import { roomCoverRevision, roomSummaryWith, type RoomSummary } from './room-summary.js';
import { guestRoomAccess } from './room-guest-access-predicate.js';
import { newRoomMembership } from './room-membership-insert.js';
import { recordRoomActivity } from './room-activity-writer.js';
import { assertRoomJoinNotBanned } from './room-ban-access.js';
import { assertRoomAcceptsNewJoins } from './room-platform-join-access.js';
import { assertRoomFriendJoin } from './room-friends-join-access.js';
import { RoomEventHub } from './room-event-hub.js';

export const ROOM_GUEST_MAX_AGE_SECONDS = 4 * 60 * 60;

@Injectable()
export class RoomGuestAccessService {
  constructor(
    private readonly database: DatabaseService,
    private readonly passwords: RoomPasswordService,
    private readonly attempts: RoomPasswordAttemptLimiter,
    private readonly eligibility: YouTubePlaybackEligibilityService,
    private readonly auth: AuthService,
    private readonly events: RoomEventHub,
    private readonly inviteAttempts: RoomInviteAttemptLimiter,
  ) {}

  async redeem(inviteToken: string, attemptKey: string, password?: string, previousSession?: string | null) {
    await this.inviteAttempts.check(inviteToken, attemptKey);
    await this.attempts.begin(attemptKey, 'guest-invite', 250);
    const tokenHash = hashRoomInviteToken(inviteToken);
    const [candidate] = await this.database.db.select({
      id: roomInvites.id,
      roomId: roomInvites.roomId,
    }).from(roomInvites).innerJoin(rooms, eq(rooms.id, roomInvites.roomId)).where(and(
      eq(roomInvites.tokenHash, tokenHash),
      eq(roomInvites.allowGuests, true),
      eq(rooms.friendsOnly, false),
      isNull(roomInvites.revokedAt),
      gt(roomInvites.expiresAt, new Date()),
    )).limit(1);
    if (!candidate) throw new NotFoundException('This link cannot be used to join as a guest.');

    if (previousSession && /^[A-Za-z0-9_-]{43}$/.test(previousSession)) {
      const [existing] = await this.database.db.select({ expiresAt: roomGuestSessions.expiresAt })
        .from(roomGuestSessions)
        .where(and(
          eq(roomGuestSessions.inviteId, candidate.id),
          eq(roomGuestSessions.tokenHash, hashOpaqueToken(previousSession)),
          gt(roomGuestSessions.expiresAt, new Date()),
        )).limit(1);
      if (existing) return { roomId: candidate.roomId, session: previousSession, expiresAt: existing.expiresAt };
    }

    const proof = await this.passwords.prepareGuestJoin(attemptKey, candidate.roomId, password);
    const session = createOpaqueToken();
    return this.database.db.transaction(async (tx) => {
      const [room] = await tx.select().from(rooms).where(eq(rooms.id, candidate.roomId)).for('update').limit(1);
      if (!room) throw new NotFoundException('Room not found.');
      await assertRoomAcceptsNewJoins(tx, room.id);
      if (room.locked) throw new ConflictException('This room is locked.');
      this.passwords.assertPasswordUnchanged(room.passwordHash, proof);

      const now = new Date();
      const [invite] = await tx.update(roomInvites).set({ uses: sql`${roomInvites.uses} + 1` }).where(and(
        eq(roomInvites.id, candidate.id),
        eq(roomInvites.allowGuests, true),
        isNull(roomInvites.revokedAt),
        gt(roomInvites.expiresAt, now),
        sql`${roomInvites.uses} < ${roomInvites.maxUses}`,
      )).returning({ expiresAt: roomInvites.expiresAt });
      if (!invite) throw new NotFoundException('This link cannot be used to join as a guest.');
      if (await countOccupiedRoomSeats(tx, room.id) >= room.maxMembers) {
        throw new ConflictException('This room is full.');
      }

      await tx.delete(roomGuestSessions).where(and(
        eq(roomGuestSessions.inviteId, candidate.id), lte(roomGuestSessions.expiresAt, now),
      ));
      const expiresAt = new Date(Math.min(invite.expiresAt.getTime(), now.getTime() + ROOM_GUEST_MAX_AGE_SECONDS * 1000));
      await tx.insert(roomGuestSessions).values({
        tokenHash: hashOpaqueToken(session), inviteId: candidate.id, createdAt: now, expiresAt,
      });
      return { roomId: room.id, session, expiresAt };
    });
  }

  private async readView(roomId: string, session: string | null) {
    const access = guestRoomAccess(roomId, session);
    const [view] = await this.database.db.select({ room: { id: rooms.id, name: rooms.name, coverRevision: roomCoverRevision }, memberPlaybackEnabled: rooms.memberPlaybackEnabled, playback: roomPlayback, inviteId: roomInvites.id }).from(roomGuestSessions)
      .innerJoin(roomInvites, eq(roomInvites.id, roomGuestSessions.inviteId))
      .innerJoin(rooms, eq(rooms.id, roomInvites.roomId))
      .leftJoin(roomPlayback, eq(roomPlayback.roomId, rooms.id))
      .where(access).limit(1);
    if (!view) throw new UnauthorizedException('Guest access expired or was revoked.');
    return view;
  }

  async getCover(roomId: string, session: string | null): Promise<Buffer> {
    const access = guestRoomAccess(roomId, session);
    const [view] = await this.database.db.select({ cover: roomCovers }).from(roomGuestSessions)
      .innerJoin(roomInvites, eq(roomInvites.id, roomGuestSessions.inviteId))
      .innerJoin(rooms, eq(rooms.id, roomInvites.roomId))
      .leftJoin(roomCovers, eq(roomCovers.roomId, rooms.id)).where(access).limit(1);
    if (!view) throw new UnauthorizedException('Guest access expired or was revoked.');
    if (!view.cover) throw new NotFoundException('Room cover not found.');
    return view.cover.image;
  }

  async checkYouTube(roomId: string, session: string | null, videoId: string) {
    const view = await this.readView(roomId, session);
    if (view.playback?.sourceKind !== 'url' || youtubeVideoIdFromUrl(view.playback.sourceUrl) !== videoId) {
      throw new NotFoundException('YouTube video not found.');
    }
    const result = await this.eligibility.check(videoId, 'guest-invite:' + view.inviteId);
    const current = await this.readView(roomId, session);
    if (current.playback?.sourceKind !== 'url' || youtubeVideoIdFromUrl(current.playback.sourceUrl) !== videoId) {
      throw new NotFoundException('YouTube video not found.');
    }
    return result;
  }

  async promote(
    roomId: string,
    guestSession: string | null,
    accountSession: string | null,
  ): Promise<RoomSummary> {
    const viewer = await this.auth.currentUser(accountSession);
    if (!guestSession || !/^[A-Za-z0-9_-]{43}$/.test(guestSession)) {
      throw new UnauthorizedException('A guest invitation is required.');
    }
    const guestTokenHash = hashOpaqueToken(guestSession);
    const now = new Date();
    let membershipAdded = false;
    const result = await this.database.db.transaction(async (tx) => {
        const [room] = await tx
          .select({ id: rooms.id, ownerId: rooms.ownerId, friendsOnly: rooms.friendsOnly, locked: rooms.locked, maxMembers: rooms.maxMembers })
          .from(rooms)
          .where(eq(rooms.id, roomId))
          .for('update')
          .limit(1);
        if (!room) throw new NotFoundException('Room not found.');

        const [account] = await tx
          .select({ id: users.id, deletedAt: users.deletedAt })
          .from(users)
          .where(eq(users.id, viewer.id))
          .for('update')
          .limit(1);
        if (!account || account.deletedAt) throw new UnauthorizedException('Authentication required.');

        const [grant] = await tx
          .select({ inviteId: roomGuestSessions.inviteId })
          .from(roomGuestSessions)
          .innerJoin(roomInvites, eq(roomInvites.id, roomGuestSessions.inviteId))
          .where(and(
            eq(roomGuestSessions.tokenHash, guestTokenHash),
            eq(roomInvites.roomId, roomId),
            eq(roomInvites.allowGuests, true),
            isNull(roomInvites.revokedAt),
            gt(roomInvites.expiresAt, now),
            gt(roomGuestSessions.expiresAt, now),
          ))
          .for('update')
          .limit(1);
        if (!grant) throw new UnauthorizedException('Guest access expired or was revoked.');
        if (room.locked) throw new ConflictException('This room is locked.');
        await assertRoomJoinNotBanned(tx, roomId, viewer.id);

        const [existing] = await tx
          .select({ role: roomMembers.role })
          .from(roomMembers)
          .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, viewer.id)))
          .limit(1);

        if (!existing) {
          await assertRoomAcceptsNewJoins(tx, roomId);
          await assertRoomFriendJoin(tx, room, viewer.id);
          const [membershipCount] = await tx
            .select({ value: sql<number>`count(*)::int` })
            .from(roomMembers)
            .where(eq(roomMembers.userId, viewer.id));
          if ((membershipCount?.value ?? 0) >= MAX_ROOM_MEMBERSHIPS_PER_USER) {
            throw new ConflictException({
              code: 'ROOM_MEMBERSHIP_LIMIT_REACHED',
              message: 'You have reached the room membership limit.',
            });
          }
          // Convert the viewer-only guest seat into the member seat atomically.
          await tx.delete(roomGuestSessions).where(and(
            eq(roomGuestSessions.tokenHash, guestTokenHash),
            eq(roomGuestSessions.inviteId, grant.inviteId),
          ));
          if (await countOccupiedRoomSeats(tx, roomId) >= room.maxMembers) {
            throw new ConflictException({ code: 'ROOM_FULL', message: 'This room has reached its member limit.' });
          }
          const [membership] = await tx
            .insert(roomMembers)
            .values(newRoomMembership(roomId, viewer.id))
            .onConflictDoNothing()
            .returning({ userId: roomMembers.userId });
          if (membership) {
            membershipAdded = true;
            await recordRoomActivity(tx, { roomId, type: 'member_joined', actorId: viewer.id });
            await tx.update(rooms).set({ updatedAt: new Date() }).where(eq(rooms.id, roomId));
          }
        } else {
          await tx.delete(roomGuestSessions).where(and(
            eq(roomGuestSessions.tokenHash, guestTokenHash),
            eq(roomGuestSessions.inviteId, grant.inviteId),
          ));
        }
        return roomSummaryWith(tx, roomId, viewer.id);
    });
    if (membershipAdded) this.events.publishMembers(roomId);
    return result;
  }

  async getRoom(roomId: string, session: string | null) {
    const view = await this.readView(roomId, session);
    const { room } = view;
    const snapshot = view.playback ? playbackView(view.playback) : null;
    const source = snapshot?.source;
    const youtubeId = source?.kind === 'url' ? youtubeVideoIdFromUrl(source.url) : null;
    const canPlay = source?.kind === 'url' && source.url.startsWith('https://') &&
      !isRoomMediaPlaybackUrl(source.url);
    const canonicalYouTubeUrl = youtubeWatchUrlFromVideoId(youtubeId);
    return {
      room,
      playback: canPlay && snapshot
        ? canonicalYouTubeUrl ? { ...snapshot, source: { kind: 'url' as const, url: canonicalYouTubeUrl } } : snapshot
        : null,
      sourceUnavailable: Boolean(snapshot && !canPlay),
      canControlPlayback: Boolean(view.memberPlaybackEnabled && canPlay),
      youTubeVideoId: youtubeId,
      serverTime: new Date(),
    };
  }
}
