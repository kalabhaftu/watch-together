import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { AccessToken, RoomServiceClient, ServerError, TrackSource } from 'livekit-server-sdk';
import { RoomLiveKitConfigService } from '../rooms/room-livekit-config.service.js';
import { TOKEN_TTL_SECONDS, serializeDirectCall, type DirectCallRow } from './direct-call-record.js';

@Injectable()
export class DirectCallTokenService {
  constructor(private readonly configuration: RoomLiveKitConfigService) {}

  requireConfiguration(): void { this.configuration.required(); }

  async issue(call: DirectCallRow, userId: string) {
    const { mediaUrl, apiKey, apiSecret } = this.configuration.required();
    const roomName = `watch-call:${call.id}`;
    const expiresAt = new Date(Date.now() + TOKEN_TTL_SECONDS * 1000).toISOString();
    try {
      const token = new AccessToken(apiKey, apiSecret, { identity: userId, ttl: TOKEN_TTL_SECONDS });
      token.addGrant({
        roomJoin: true, room: roomName, canSubscribe: true, canPublish: true, canPublishData: false,
        canPublishSources: call.kind === 'video'
          ? [TrackSource.MICROPHONE, TrackSource.CAMERA] : [TrackSource.MICROPHONE],
      });
      return { call: serializeDirectCall(call), serverUrl: mediaUrl, roomName, token: await token.toJwt(), expiresAt };
    } catch {
      throw new ServiceUnavailableException('Call media is temporarily unavailable.');
    }
  }

  async deleteRoom(callId: string): Promise<void> {
    const config = this.configuration.required();
    const client = new RoomServiceClient(config.adminUrl, config.apiKey, config.apiSecret, {
      requestTimeout: 3, failover: false,
    });
    try {
      await client.deleteRoom(`watch-call:${callId}`);
    } catch (error) {
      if (error instanceof ServerError && error.code === 'not_found') return;
      throw new ServiceUnavailableException('Call media cleanup is temporarily unavailable.');
    }
  }
}
