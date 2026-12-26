import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DirectMessageHistoryService } from './direct-message-history.service.js';
import { DirectMessageMutationsService } from './direct-message-mutations.service.js';
import { DirectMessageReactionsController } from './direct-message-reactions.controller.js';
import { DirectMessageReactionsService } from './direct-message-reactions.service.js';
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
  imports: [AuthModule],
  controllers: [DirectMessagesController, DirectMessageReactionsController, DirectMessageTypingController, DirectMessageEventsController, DirectMessageAccountEventsController],
  providers: [
    DirectMessagesService,
    DirectMessageHistoryService,
    DirectMessageMutationsService,
    DirectMessageReactionsService,
    DirectMessageSendService,
    DirectMessageConversationAccessService,
    DirectMessageEventsHub,
    DirectMessageTypingService,
  ],
})
export class DirectMessagesModule {}
