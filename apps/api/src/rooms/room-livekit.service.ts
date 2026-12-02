import { Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { AccessToken, TrackSource } from 'livekit-server-sdk';
import { and, eq } from 'drizzle-orm';
import type { PublicUser } from '../auth/auth.types.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { roomMembers } from '../database/schema.js';
import { RoomLiveKitConfigService } from './room-livekit-config.service.js';

const LIVEKIT_TOKEN_TTL_SECONDS = 5 * 60;
const LIVEKIT_TOKEN_TTL = '5m';
const LIVEKIT_TOKEN_USER_PER_MINUTE = 20;
const LIVEKIT_TOKEN_ROOM_PER_MINUTE = 10;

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
  ) {}

  async issueRoomToken(roomId: string, user: PublicUser): Promise<RoomLiveKitTokenResponse> {
    return this.database.db.transaction(async (tx) => {
      const [membership] = await tx
        .select({ userId: roomMembers.userId })
        .from(roomMembers)
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, user.id)))
        .for('share')
        .limit(1);
      if (!membership) throw new NotFoundException('Room not found.');

      this.rateLimiter.consume('livekit-token-user', user.id, LIVEKIT_TOKEN_USER_PER_MINUTE, 60_000);
      this.rateLimiter.consume('livekit-token-room', `${roomId}:${user.id}`, LIVEKIT_TOKEN_ROOM_PER_MINUTE, 60_000);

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
}
