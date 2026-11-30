import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { FriendsService } from './friends.service.js';
import { PresenceService } from './presence.service.js';
import { FriendsController, PresenceController } from './social.controller.js';

@Module({
  imports: [AuthModule],
  controllers: [FriendsController, PresenceController],
  providers: [FriendsService, PresenceService],
})
export class SocialModule {}
