import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { RoomLiveKitController } from './room-livekit.controller.js';
import { RoomLiveKitService } from './room-livekit.service.js';

@Module({
  imports: [AuthModule],
  controllers: [RoomLiveKitController],
  providers: [RoomLiveKitService],
})
export class RoomLiveKitModule {}
