import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DirectMessagesModule } from './direct-messages.module.js';
import { FriendRequestsService } from './friend-requests.service.js';
import { FriendshipsService } from './friendships.service.js';
import { PresenceService } from './presence.service.js';
import { FriendsController, PresenceController } from './social.controller.js';
import { BlocksController } from './blocks.controller.js';
import { BlocksService } from './blocks.service.js';

@Module({
  imports: [AuthModule, DirectMessagesModule],
  controllers: [FriendsController, PresenceController, BlocksController],
  providers: [FriendRequestsService, FriendshipsService, PresenceService, BlocksService],
})
export class SocialModule {}
