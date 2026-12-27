import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { AccessToken, TrackSource } from 'livekit-server-sdk';
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import type { PublicUser } from '../auth/auth.types.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { roomMembers, roomPlayback, rooms } from '../database/schema.js';
import { RoomLiveKitConfigService } from './room-livekit-config.service.js';
import { assertPlaybackOwner, lockRoomForPlayback } from './playback-room-access.js';
import { RoomLiveKitParticipantService } from './room-livekit-participant.service.js';
import { nextRevision } from './playback-validation.js';
import { readPlayback } from './playback-query.js';
import { RoomEventHub } from './room-event-hub.js';
import { playbackPositionAt } from './playback-position.js';

const LIVEKIT_TOKEN_TTL_SECONDS = 5 * 60;
const LIVEKIT_TOKEN_TTL = '5m';
const LIVEKIT_TOKEN_USER_PER_MINUTE = 20;
const LIVEKIT_TOKEN_ROOM_PER_MINUTE = 10;
const PLAYBACK_STREAM_TOKEN_TTL_SECONDS = 60;
const PLAYBACK_STREAM_TOKEN_TTL = '60s';
const PLAYBACK_STREAM_TOKEN_USER_PER_MINUTE = 12;
const PLAYBACK_STREAM_TOKEN_ROOM_PER_MINUTE = 30;
const SOURCE_FINGERPRINT_PATTERN = /^[0-9a-f]{64}$/;

export type PlaybackStreamRole = 'publisher' | 'subscriber';

export type PlaybackStreamTokenResponse = RoomLiveKitTokenResponse & {
  role: PlaybackStreamRole;
  sourceFingerprint: string;
  streamSessionId: string;
};

export type RoomLiveKitTokenResponse = {
  serverUrl: string;
  roomName: string;
  token: string;
  expiresAt: string;
};

function unavailable(): ServiceUnavailableException {
  return new ServiceUnavailableException('Live media is not available.');
}

@Injectable()
export class RoomLiveKitService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly configuration: RoomLiveKitConfigService,
    private readonly participants: RoomLiveKitParticipantService,
    private readonly events: RoomEventHub,
  ) {}

  async issueRoomToken(roomId: string, user: PublicUser): Promise<RoomLiveKitTokenResponse> {
    await this.requireMembership(roomId, user.id);
    await this.rateLimiter.consumeShared('livekit-token-user', user.id, LIVEKIT_TOKEN_USER_PER_MINUTE, 60_000);
    await this.rateLimiter.consumeShared('livekit-token-room', `${roomId}:${user.id}`, LIVEKIT_TOKEN_ROOM_PER_MINUTE, 60_000);
    return this.database.db.transaction(async (tx) => {
      const [membership] = await tx
        .select({ userId: roomMembers.userId })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, user.id)))
        .for('share')
        .limit(1);
      if (!membership) throw new NotFoundException('Room not found.');

      const { mediaUrl, apiKey, apiSecret } = this.configuration.required();
      const roomName = `watch:${roomId}`;
      const issuedAt = Date.now();
      const expiresAt = new Date(issuedAt + LIVEKIT_TOKEN_TTL_SECONDS * 1_000).toISOString();

      let token: string;
      try {
        const accessToken = new AccessToken(apiKey, apiSecret, {
          identity: user.id,
          name: user.profile.displayName,
          ttl: LIVEKIT_TOKEN_TTL,
        });
        accessToken.addGrant({
          roomJoin: true,
          room: roomName,
          canPublishSources: [
            TrackSource.MICROPHONE,
            TrackSource.CAMERA,
            TrackSource.SCREEN_SHARE,
            TrackSource.SCREEN_SHARE_AUDIO,
          ],
          canSubscribe: true,
          canPublishData: false,
        });
        token = await accessToken.toJwt();
      } catch {
        // SDK/configuration errors may contain credential details; expose no implementation data.
        throw unavailable();
      }

      return { serverUrl: mediaUrl, roomName, token, expiresAt };
    });
  }

  async readCallState(roomId: string, user: PublicUser) {
    const [membership] = await this.database.db
      .select({ userId: roomMembers.userId })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, user.id)))
      .limit(1);
    if (!membership) throw new NotFoundException('Room not found.');
    const [room] = await this.database.db
      .select({ ownerId: rooms.ownerId })
      .from(rooms)
      .where(eq(rooms.id, roomId))
      .limit(1);
    if (!room) throw new NotFoundException('Room not found.');

    await this.rateLimiter.consumeShared('call-state-user', user.id, 120, 60_000);
    const participants = await this.participants.listRoomParticipants(roomId);
    if (participants === null) return { available: false, hostPresent: false, participants: [] };
    const members = participants.filter((participant) => isUuid(participant.identity));
    return {
      available: true,
      hostPresent: members.some((participant) => participant.identity.toLowerCase() === room.ownerId.toLowerCase()),
      participants: members.map((participant) => ({
        userId: participant.identity.toLowerCase(),
        displayName: participant.name.slice(0, 80),
      })),
    };
  }

  async issuePlaybackStreamToken(
    roomId: string,
    user: PublicUser,
    role: PlaybackStreamRole,
    sourceFingerprint: string,
    requestedStreamSessionId?: string,
  ): Promise<PlaybackStreamTokenResponse> {
    this.assertSourceFingerprint(sourceFingerprint);
    if (role !== 'publisher' && role !== 'subscriber') {
      throw new BadRequestException('Playback stream role is invalid.');
    }
    if (role === 'subscriber' && !isUuid(requestedStreamSessionId)) {
      throw new BadRequestException('A valid streamSessionId is required for subscribers.');
    }

    await this.requireMembership(roomId, user.id);
    await this.rateLimiter.consumeShared('playback-stream-token-user', user.id, PLAYBACK_STREAM_TOKEN_USER_PER_MINUTE, 60_000);
    await this.rateLimiter.consumeShared(
      'playback-stream-token-room',
      `${roomId}:${user.id}`,
      PLAYBACK_STREAM_TOKEN_ROOM_PER_MINUTE,
      60_000,
    );

    const result = await this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, user.id, role === 'publisher' ? 'update' : 'share');
      if (role === 'publisher') {
        const [membership] = await tx
          .select({ role: roomMembers.role })
          .from(roomMembers)
          .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, user.id)))
          .for('share')
          .limit(1);
        if (room.ownerId !== user.id || membership?.role !== 'owner') {
          throw new ForbiddenException('Only the room owner can publish local playback.');
        }
      }

      const [playback] = await tx
        .select({
          revision: roomPlayback.revision,
          sourceKind: roomPlayback.sourceKind,
          sourceFingerprint: roomPlayback.sourceFingerprint,
          streamSessionId: roomPlayback.streamSessionId,
          positionMs: roomPlayback.positionMs,
          isPlaying: roomPlayback.isPlaying,
          playbackRate: roomPlayback.playbackRate,
          updatedAt: roomPlayback.updatedAt,
        })
        .from(roomPlayback)
        .where(eq(roomPlayback.roomId, roomId))
        .for('share')
        .limit(1);
      if (playback?.sourceKind !== 'local-file' || playback.sourceFingerprint !== sourceFingerprint) {
        throw new ConflictException({
          code: 'PLAYBACK_SOURCE_CHANGED',
          message: 'The room is no longer using this local file.',
        });
      }

      let streamSessionId: string;
      if (role === 'publisher') {
        streamSessionId = randomUUID();
      } else {
        if (playback.streamSessionId !== requestedStreamSessionId) {
          throw new ConflictException({
            code: 'PLAYBACK_STREAM_SESSION_CHANGED',
            message: 'The room playback stream has changed.',
          });
        }
        streamSessionId = playback.streamSessionId!;
      }

      const { mediaUrl, apiKey, apiSecret } = this.configuration.required();
      const roomName = `watch-playback:${roomId}:${streamSessionId}`;
      const expiresAt = new Date(Date.now() + PLAYBACK_STREAM_TOKEN_TTL_SECONDS * 1_000).toISOString();

      let token: string;
      try {
        const accessToken = new AccessToken(apiKey, apiSecret, {
          identity: user.id,
          name: user.profile.displayName,
          ttl: PLAYBACK_STREAM_TOKEN_TTL,
        });
        accessToken.addGrant({
          roomJoin: true,
          room: roomName,
          canPublish: role === 'publisher',
          canPublishSources: role === 'publisher'
            ? [TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO]
            : [],
          canSubscribe: role === 'subscriber',
          canPublishData: false,
        });
        token = await accessToken.toJwt();
      } catch {
        // SDK/configuration errors may contain credential details; expose no implementation data.
        throw unavailable();
      }

      let playbackSnapshot: Awaited<ReturnType<typeof readPlayback>> = null;
      if (role === 'publisher') {
        // Sign the new session before mutating the current one. A later database
        // failure must not revoke the only currently advertised publisher.
        const streamStartedAt = new Date();
        await tx.update(roomPlayback)
          .set({
            streamSessionId,
            revision: nextRevision(playback.revision),
            positionMs: playbackPositionAt(playback, streamStartedAt),
            updatedAt: streamStartedAt,
          })
          .where(eq(roomPlayback.roomId, roomId));
        playbackSnapshot = await readPlayback(tx, roomId);
        if (!playbackSnapshot) throw new Error('Playback stream session update did not return a snapshot.');
        if (playback.streamSessionId) {
          await this.participants.revokePlaybackPublisher(roomId, user.id, playback.streamSessionId);
        }
      }

      return {
        response: { serverUrl: mediaUrl, roomName, token, expiresAt, role, sourceFingerprint, streamSessionId },
        playbackSnapshot,
      };
    });
    if (result.playbackSnapshot) this.events.publishSnapshot(roomId, result.playbackSnapshot, new Date());
    return result.response;
  }

  async stopPlaybackStream(
    roomId: string,
    user: PublicUser,
    sourceFingerprint: string,
    streamSessionId: string,
  ): Promise<{ stopped: true }> {
    this.assertSourceFingerprint(sourceFingerprint);
    if (!isUuid(streamSessionId)) throw new BadRequestException('A valid streamSessionId is required.');
    const playbackSnapshot = await this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, user.id, 'update');
      assertPlaybackOwner(room, user.id);
      const [membership] = await tx
        .select({ role: roomMembers.role })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, user.id)))
        .for('share')
        .limit(1);
      if (membership?.role !== 'owner') {
        throw new ForbiddenException('Only the room owner can stop local playback.');
      }

      const [playback] = await tx
        .select({
          revision: roomPlayback.revision,
          sourceKind: roomPlayback.sourceKind,
          sourceFingerprint: roomPlayback.sourceFingerprint,
          streamSessionId: roomPlayback.streamSessionId,
          positionMs: roomPlayback.positionMs,
          isPlaying: roomPlayback.isPlaying,
          playbackRate: roomPlayback.playbackRate,
          updatedAt: roomPlayback.updatedAt,
        })
        .from(roomPlayback)
        .where(eq(roomPlayback.roomId, roomId))
        .for('share')
        .limit(1);
      if (
        playback?.sourceKind !== 'local-file' ||
        playback.sourceFingerprint !== sourceFingerprint ||
        playback.streamSessionId !== streamSessionId
      ) {
        // Stop may arrive from cleanup for a source that has already changed. The
        // source-change transaction revoked its former publisher before committing.
        // A generation check protects a later A→B→A stream from stale cleanup.
        return null;
      }

      const streamStoppedAt = new Date();
      await tx.update(roomPlayback)
        .set({
          streamSessionId: null,
          revision: nextRevision(playback.revision),
          positionMs: playbackPositionAt(playback, streamStoppedAt),
          updatedAt: streamStoppedAt,
        })
        .where(eq(roomPlayback.roomId, roomId));
      const updated = await readPlayback(tx, roomId);
      if (!updated) throw new Error('Stopped playback stream did not return a snapshot.');
      await this.participants.revokePlaybackPublisher(roomId, user.id, streamSessionId);
      return updated;
    });
    if (playbackSnapshot) this.events.publishSnapshot(roomId, playbackSnapshot, new Date());
    return { stopped: true };
  }

  private async requireMembership(roomId: string, userId: string): Promise<void> {
    const [membership] = await this.database.db
      .select({ userId: roomMembers.userId })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
      .limit(1);
    if (!membership) throw new NotFoundException('Room not found.');
  }

  private assertSourceFingerprint(sourceFingerprint: string): void {
    if (!SOURCE_FINGERPRINT_PATTERN.test(sourceFingerprint)) {
      throw new BadRequestException('Source fingerprint must be 64 lowercase hexadecimal characters.');
    }
  }
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
