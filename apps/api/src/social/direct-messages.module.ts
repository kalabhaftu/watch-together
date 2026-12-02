import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DirectMessageHistoryService } from './direct-message-history.service.js';
import { DirectMessageSendService } from './direct-message-send.service.js';
import { DirectMessageTypingController } from './direct-message-typing.controller.js';
import { DirectMessageTypingHub } from './direct-message-typing-hub.js';
import { DirectMessageTypingService } from './direct-message-typing.service.js';
import { DirectMessagesController } from './direct-messages.controller.js';
import { DirectMessagesService } from './direct-messages.service.js';

@Module({
  imports: [AuthModule],
  controllers: [DirectMessagesController, DirectMessageTypingController],
  providers: [
    DirectMessagesService,
    DirectMessageHistoryService,
    DirectMessageSendService,
    DirectMessageTypingHub,
    DirectMessageTypingService,
  ],
})
export class DirectMessagesModule {}
