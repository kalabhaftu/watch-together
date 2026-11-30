import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { FriendsService } from './friends.service.js';
import { PresenceService } from './presence.service.js';
import { FriendsController, PresenceController } from './social.controller.js';
import { DirectMessagesController } from './direct-messages.controller.js';
import { DirectMessagesService } from './direct-messages.service.js';
import { BlocksController } from './blocks.controller.js';
import { BlocksService } from './blocks.service.js';

@Module({
  imports: [AuthModule],
  controllers: [FriendsController, PresenceController, DirectMessagesController, BlocksController],
  providers: [FriendsService, PresenceService, DirectMessagesService, BlocksService],
})
export class SocialModule {}
