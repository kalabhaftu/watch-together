import { NotFoundException, ServiceUnavailableException, Injectable } from '@nestjs/common';
import { AccessToken, TrackSource } from 'livekit-server-sdk';
import { and, eq } from 'drizzle-orm';
import type { PublicUser } from '../auth/auth.types.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { roomMembers } from '../database/schema.js';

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

type LiveKitConfiguration = {
  serverUrl: string;
  apiKey: string;
  apiSecret: string;
};

const LIVEKIT_CREDENTIAL_PATTERN = /^[\x21-\x7e]{1,512}$/;

function unavailable(): ServiceUnavailableException {
  return new ServiceUnavailableException('Live media is not available.');
}

function isLocalHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/\.$/u, '');
  return normalized === 'localhost' ||
    normalized === '0.0.0.0' ||
    normalized.startsWith('127.') ||
    normalized === '[::1]' ||
    normalized === '::1';
}

function configuredServerUrl(value: string | undefined): string {
  if (!value?.trim() || value.trim().length > 2_048) throw unavailable();

  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    throw unavailable();
  }

  if (
    !parsed.hostname ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    parsed.pathname !== '/'
  ) {
    throw unavailable();
  }

  const developmentLocal = process.env.NODE_ENV === 'development' && isLocalHost(parsed.hostname);
  const isDevelopmentHttp = developmentLocal && parsed.protocol === 'http:';
  const isDevelopmentWebSocket = developmentLocal && parsed.protocol === 'ws:';
  const isSecureWebSocket = parsed.protocol === 'wss:' && !isLocalHost(parsed.hostname);

  if (!isDevelopmentHttp && !isDevelopmentWebSocket && !isSecureWebSocket) throw unavailable();

  // LiveKit clients consume a websocket endpoint; map local development HTTP URLs to WS.
  const protocol = parsed.protocol === 'http:' ? 'ws:' : parsed.protocol;
  return `${protocol}//${parsed.host}`;
}

function liveKitConfiguration(): LiveKitConfiguration {
  const apiKey = process.env.LIVEKIT_API_KEY?.trim();
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim();
  if (
    !apiKey ||
    !apiSecret ||
    apiKey.length > 512 ||
    !LIVEKIT_CREDENTIAL_PATTERN.test(apiKey) ||
    !LIVEKIT_CREDENTIAL_PATTERN.test(apiSecret)
  ) {
    throw unavailable();
  }

  return {
    serverUrl: configuredServerUrl(process.env.LIVEKIT_URL),
    apiKey,
    apiSecret,
  };
}

@Injectable()
export class RoomLiveKitService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async issueRoomToken(roomId: string, user: PublicUser): Promise<RoomLiveKitTokenResponse> {
    const [membership] = await this.database.db
      .select({ userId: roomMembers.userId })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, user.id)))
      .limit(1);
    if (!membership) throw new NotFoundException('Room not found.');

    // This limiter is process-local, matching the existing API limiter; production replicas need shared limits.
    this.rateLimiter.consume(
      'livekit-token-user',
      user.id,
      LIVEKIT_TOKEN_USER_PER_MINUTE,
      60_000,
    );
    this.rateLimiter.consume(
      'livekit-token-room',
      `${roomId}:${user.id}`,
      LIVEKIT_TOKEN_ROOM_PER_MINUTE,
      60_000,
    );

    const { serverUrl, apiKey, apiSecret } = liveKitConfiguration();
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
        canPublishSources: [TrackSource.MICROPHONE],
        canSubscribe: true,
        canPublishData: false,
      });
      token = await accessToken.toJwt();
    } catch {
      // SDK/configuration errors may contain credential details; expose no implementation data.
      throw unavailable();
    }

    return { serverUrl, roomName, token, expiresAt };
  }
}
