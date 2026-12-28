import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { RoomLiveKitModule } from '../rooms/room-livekit.module.js';
import { DirectCallController } from './direct-call.controller.js';
import { DirectCallService } from './direct-call.service.js';
import { DirectCallTokenService } from './direct-call-token.service.js';
import { DirectCallMaintenanceService } from './direct-call-maintenance.service.js';
import { DirectMessageHistoryService } from './direct-message-history.service.js';
import { DirectMessageMutationsService } from './direct-message-mutations.service.js';
import { DirectMessageRetentionService } from './direct-message-retention.service.js';
import { DirectMessageReactionsController } from './direct-message-reactions.controller.js';
import { DirectMessageReactionsService } from './direct-message-reactions.service.js';
import { DirectMessagePinsController } from './direct-message-pins.controller.js';
import { DirectMessagePinsService } from './direct-message-pins.service.js';
import { DirectMessageAccountEventsController } from './direct-message-account-events.controller.js';
import { DirectMessageConversationAccessService } from './direct-message-conversation-access.service.js';
import { DirectMessageEventsController } from './direct-message-events.controller.js';
import { DirectMessageEventsHub } from './direct-message-events-hub.js';
import { DirectMessageSendService } from './direct-message-send.service.js';
import { DirectMessageTypingController } from './direct-message-typing.controller.js';
import { DirectMessageTypingService } from './direct-message-typing.service.js';
import { DirectMessagesController } from './direct-messages.controller.js';
import { DirectMessagesService } from './direct-messages.service.js';

@Module({
  imports: [AuthModule, RoomLiveKitModule],
  controllers: [DirectMessagesController, DirectMessageReactionsController, DirectMessagePinsController, DirectMessageTypingController, DirectMessageEventsController, DirectMessageAccountEventsController, DirectCallController],
  providers: [
    DirectMessagesService,
    DirectMessageHistoryService,
    DirectMessageMutationsService,
    DirectMessageRetentionService,
    DirectMessageReactionsService,
    DirectMessagePinsService,
    DirectMessageSendService,
    DirectMessageConversationAccessService,
    DirectMessageEventsHub,
    DirectMessageTypingService,
    DirectCallService,
    DirectCallTokenService,
    DirectCallMaintenanceService,
  ],
})
export class DirectMessagesModule {}
