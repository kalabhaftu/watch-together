import { Module } from '@nestjs/common';
import { RoomLiveKitConfigService } from './room-livekit-config.service.js';
import { RoomLiveKitParticipantService } from './room-livekit-participant.service.js';

@Module({
  providers: [RoomLiveKitConfigService, RoomLiveKitParticipantService],
  exports: [RoomLiveKitConfigService, RoomLiveKitParticipantService],
})
export class RoomLiveKitModule {}
