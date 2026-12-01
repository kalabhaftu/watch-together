import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { RoomLiveKitController } from './room-livekit.controller.js';
import { RoomLiveKitConfigService } from './room-livekit-config.service.js';
import { RoomLiveKitParticipantService } from './room-livekit-participant.service.js';
import { RoomLiveKitService } from './room-livekit.service.js';

@Module({
  imports: [AuthModule],
  controllers: [RoomLiveKitController],
  providers: [RoomLiveKitConfigService, RoomLiveKitParticipantService, RoomLiveKitService],
  exports: [RoomLiveKitParticipantService],
})
export class RoomLiveKitModule {}
