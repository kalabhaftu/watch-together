import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { RoomServiceClient, ServerError } from 'livekit-server-sdk';
import { RoomLiveKitConfigService } from './room-livekit-config.service.js';

function unavailable(): ServiceUnavailableException {
  return new ServiceUnavailableException('Live media access could not be updated. Try again shortly.');
}

@Injectable()
export class RoomLiveKitParticipantService {
  constructor(private readonly configuration: RoomLiveKitConfigService) {}

  async disconnectMember(roomId: string, userId: string): Promise<void> {
    const configuration = this.configuration.optional();
    // With no configured token issuer, no current API call can create a LiveKit participant.
    if (!configuration) return;

    const client = new RoomServiceClient(
      configuration.adminUrl,
      configuration.apiKey,
      configuration.apiSecret,
      { requestTimeout: 3, failover: false },
    );

    try {
      await client.removeParticipant(`watch:${roomId}`, userId, {
        // Invalidate tokens minted before this removal as well as disconnecting an active participant.
        revokeTokenTs: BigInt(Math.floor(Date.now() / 1_000) + 1),
      });
    } catch (error) {
      // A participant may never have joined, or the room may already be empty.
      if (error instanceof ServerError && error.code === 'not_found') return;
      throw unavailable();
    }
  }
}
