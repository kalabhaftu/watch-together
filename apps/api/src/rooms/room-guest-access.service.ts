import { ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { and, eq, gt, isNull, lte, sql } from 'drizzle-orm';
import { createOpaqueToken, hashOpaqueToken } from '../auth/crypto.js';
import { DatabaseService } from '../database/database.service.js';
import { roomGuestSessions, roomInvites, roomPlayback, rooms } from '../database/schema.js';
import { RoomPasswordService } from './room-password.service.js';
import { RoomPasswordAttemptLimiter } from './room-password-attempt-limiter.js';
import { playbackView } from './playback-query.js';
import { isRoomMediaPlaybackUrl } from './room-media-url.js';
import { youtubeVideoIdFromUrl, youtubeWatchUrlFromVideoId } from '../../../../packages/contracts/youtube-playback.js';
import { YouTubePlaybackEligibilityService } from './youtube-playback-eligibility.service.js';
import { countOccupiedRoomSeats } from './room-seat-count.js';

export const ROOM_GUEST_MAX_AGE_SECONDS = 4 * 60 * 60;

@Injectable()
export class RoomGuestAccessService {
  constructor(
    private readonly database: DatabaseService,
    private readonly passwords: RoomPasswordService,
    private readonly attempts: RoomPasswordAttemptLimiter,
    private readonly eligibility: YouTubePlaybackEligibilityService,
  ) {}

  async redeem(inviteToken: string, attemptKey: string, password?: string, previousSession?: string | null) {
    this.attempts.begin(attemptKey, 'guest-invite', Date.now(), 250);
    const tokenHash = hashOpaqueToken(inviteToken);
    const [candidate] = await this.database.db.select({
      id: roomInvites.id,
      roomId: roomInvites.roomId,
    }).from(roomInvites).where(and(
      eq(roomInvites.tokenHash, tokenHash),
      eq(roomInvites.allowGuests, true),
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
    if (!session || !/^[A-Za-z0-9_-]{43}$/.test(session)) {
      throw new UnauthorizedException('A guest invitation is required.');
    }
    const now = new Date();
    const [view] = await this.database.db.select({ room: { id: rooms.id, name: rooms.name }, playback: roomPlayback, inviteId: roomInvites.id }).from(roomGuestSessions)
      .innerJoin(roomInvites, eq(roomInvites.id, roomGuestSessions.inviteId))
      .innerJoin(rooms, eq(rooms.id, roomInvites.roomId))
      .leftJoin(roomPlayback, eq(roomPlayback.roomId, rooms.id))
      .where(and(
        eq(roomGuestSessions.tokenHash, hashOpaqueToken(session)),
        eq(rooms.id, roomId),
        eq(roomInvites.allowGuests, true),
        isNull(roomInvites.revokedAt),
        gt(roomInvites.expiresAt, now),
        gt(roomGuestSessions.expiresAt, now),
      )).limit(1);
    if (!view) throw new UnauthorizedException('Guest access expired or was revoked.');
    return view;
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
      youTubeVideoId: youtubeId,
      serverTime: new Date(),
    };
  }
}
