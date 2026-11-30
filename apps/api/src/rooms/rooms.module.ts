import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PlaybackController } from './playback.controller.js';
import { PlaybackService } from './playback.service.js';
import { RoomEventHub } from './room-event-hub.js';
import { RoomsController } from './rooms.controller.js';
import { RoomsService } from './rooms.service.js';

@Module({
  imports: [AuthModule],
  controllers: [RoomsController, PlaybackController],
  providers: [RoomsService, PlaybackService, RoomEventHub],
})
export class RoomsModule {}
