import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PlaybackController } from './playback.controller.js';
import { PlaybackEventsController } from './playback-events.controller.js';
import { PlaybackService } from './playback.service.js';
import { RoomEventHub } from './room-event-hub.js';
import { RoomsController } from './rooms.controller.js';
import { RoomInvitationsService } from './room-invitations.service.js';
import { RoomMessagesService } from './room-messages.service.js';
import { RoomTargetedInvitationsController } from './room-targeted-invitations.controller.js';
import { RoomTargetedInvitationsService } from './room-targeted-invitations.service.js';
import { RoomMetadataController } from './room-metadata.controller.js';
import { RoomMetadataService } from './room-metadata.service.js';
import { RoomsService } from './rooms.service.js';
import { WatchlistController } from './watchlist.controller.js';
import { WatchlistService } from './watchlist.service.js';

@Module({
  imports: [AuthModule],
  controllers: [
    RoomsController,
    RoomTargetedInvitationsController,
    RoomMetadataController,
    PlaybackController,
    PlaybackEventsController,
    WatchlistController,
  ],
  providers: [
    RoomsService,
    RoomInvitationsService,
    RoomTargetedInvitationsService,
    RoomMetadataService,
    RoomMessagesService,
    PlaybackService,
    RoomEventHub,
    WatchlistService,
  ],
})
export class RoomsModule {}
