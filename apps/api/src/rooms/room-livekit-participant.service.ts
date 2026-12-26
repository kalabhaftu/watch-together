import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { RoomServiceClient, ServerError } from 'livekit-server-sdk';
import { DatabaseService } from '../database/database.service.js';
import { roomPlayback } from '../database/schema.js';
import { RoomLiveKitConfigService } from './room-livekit-config.service.js';

function unavailable(): ServiceUnavailableException {
  return new ServiceUnavailableException('Live media access could not be updated. Try again shortly.');
}

@Injectable()
export class RoomLiveKitParticipantService {
  constructor(
    private readonly configuration: RoomLiveKitConfigService,
    private readonly database: DatabaseService,
  ) {}

  async disconnectMember(roomId: string, userId: string, streamSessionId?: string | null): Promise<void> {
    const configuration = this.configuration.optional();
    // With no configured token issuer, no current API call can create a LiveKit participant.
    if (!configuration) return;

    const client = new RoomServiceClient(
      configuration.adminUrl,
      configuration.apiKey,
      configuration.apiSecret,
      { requestTimeout: 3, failover: false },
    );

    const revokeTokenTs = BigInt(Math.floor(Date.now() / 1_000) + 1);
    const activeSessionId = streamSessionId === undefined
      ? await this.readStreamSessionId(roomId)
      : streamSessionId;
    const removals = [this.removeIfPresent(client, `watch:${roomId}`, userId, revokeTokenTs)];
    if (activeSessionId) {
      removals.push(this.removeIfPresent(client, `watch-playback:${roomId}:${activeSessionId}`, userId, revokeTokenTs));
    }
    await Promise.all(removals);
  }

  async listRoomParticipants(roomId: string): Promise<Array<{ identity: string; name: string }> | null> {
    const configuration = this.configuration.optional();
    if (!configuration) return null;

    const client = new RoomServiceClient(
      configuration.adminUrl,
      configuration.apiKey,
      configuration.apiSecret,
      { requestTimeout: 3, failover: false },
    );
    try {
      const participants = await client.listParticipants(`watch:${roomId}`);
      return participants.map((participant) => ({
        identity: participant.identity,
        name: participant.name?.trim() || 'Room member',
      }));
    } catch (error) {
      if (error instanceof ServerError && error.code === 'not_found') return [];
      throw unavailable();
    }
  }

  async deleteRoom(roomId: string): Promise<void> {
    const configuration = this.configuration.optional();
    if (!configuration) return;

    const client = new RoomServiceClient(
      configuration.adminUrl,
      configuration.apiKey,
      configuration.apiSecret,
      { requestTimeout: 3, failover: false },
    );
    try {
      await client.deleteRoom(`watch:${roomId}`);
    } catch (error) {
      if (error instanceof ServerError && error.code === 'not_found') return;
      throw unavailable();
    }
  }

  async revokePlaybackPublisher(roomId: string, userId: string, streamSessionId: string | null): Promise<void> {
    if (!streamSessionId) return;
    const configuration = this.configuration.optional();
    // Without an issuer configuration there cannot be an API-issued playback participant.
    if (!configuration) return;

    const client = new RoomServiceClient(
      configuration.adminUrl,
      configuration.apiKey,
      configuration.apiSecret,
      { requestTimeout: 3, failover: false },
    );
    await this.removeIfPresent(
      client,
      `watch-playback:${roomId}:${streamSessionId}`,
      userId,
      BigInt(Math.floor(Date.now() / 1_000) + 1),
    );
  }

  async deletePlaybackRoom(roomId: string, streamSessionId: string | null): Promise<void> {
    if (!streamSessionId) return;
    const configuration = this.configuration.optional();
    if (!configuration) return;
    const client = new RoomServiceClient(configuration.adminUrl, configuration.apiKey, configuration.apiSecret,
      { requestTimeout: 3, failover: false });
    try {
      await client.deleteRoom(`watch-playback:${roomId}:${streamSessionId}`);
    } catch (error) {
      if (error instanceof ServerError && error.code === 'not_found') return;
      throw unavailable();
    }
  }

  private async readStreamSessionId(roomId: string): Promise<string | null> {
    const [playback] = await this.database.db
      .select({ streamSessionId: roomPlayback.streamSessionId })
      .from(roomPlayback)
      .where(eq(roomPlayback.roomId, roomId))
      .limit(1);
    return playback?.streamSessionId ?? null;
  }

  private async removeIfPresent(
    client: RoomServiceClient,
    roomName: string,
    userId: string,
    revokeTokenTs: bigint,
  ): Promise<void> {
    try {
      await client.removeParticipant(roomName, userId, { revokeTokenTs });
    } catch (error) {
      // A participant may never have joined, or the room may already be empty.
      if (error instanceof ServerError && error.code === 'not_found') return;
      throw unavailable();
    }
  }
}
