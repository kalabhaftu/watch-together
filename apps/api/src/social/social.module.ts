import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SocialAccountDeletionService } from './account-deletion-social-cleanup.service.js';
import { DirectMessagesModule } from './direct-messages.module.js';
import { FriendRequestsService } from './friend-requests.service.js';
import { FriendshipsService } from './friendships.service.js';
import { PresenceService } from './presence.service.js';
import { FriendsController, PresenceController } from './social.controller.js';
import { BlocksController } from './blocks.controller.js';
import { BlocksService } from './blocks.service.js';
import { FriendSearchController } from './friend-search.controller.js';
import { FriendSearchService } from './friend-search.service.js';
import { RecentParticipantsController } from './recent-participants.controller.js';
import { RecentParticipantsService } from './recent-participants.service.js';

@Module({
  imports: [AuthModule, DirectMessagesModule],
  controllers: [FriendsController, FriendSearchController, PresenceController, BlocksController, RecentParticipantsController],
  providers: [
    FriendRequestsService,
    FriendshipsService,
    FriendSearchService,
    PresenceService,
    RecentParticipantsService,
    BlocksService,
    SocialAccountDeletionService,
  ],
  exports: [SocialAccountDeletionService],
})
export class SocialModule {}
