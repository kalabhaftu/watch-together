import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DirectMessageHistoryService } from './direct-message-history.service.js';
import { DirectMessageSendService } from './direct-message-send.service.js';
import { DirectMessagesController } from './direct-messages.controller.js';
import { DirectMessagesService } from './direct-messages.service.js';

@Module({
  imports: [AuthModule],
  controllers: [DirectMessagesController],
  providers: [DirectMessagesService, DirectMessageHistoryService, DirectMessageSendService],
})
export class DirectMessagesModule {}
