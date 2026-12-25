import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { RoomLiveKitModule } from '../rooms/room-livekit.module.js';
import { RoomsModule } from '../rooms/rooms.module.js';
import { SocialModule } from '../social/social.module.js';
import { MediaLibraryModule } from '../media-library/media-library.module.js';
import { MessageAttachmentsModule } from '../message-attachments/message-attachments.module.js';
import { SharedBrowserModule } from '../shared-browser/shared-browser.module.js';
import { AccountDeletionController } from './account-deletion.controller.js';
import { GuestAccountClearController } from './guest-account-clear.controller.js';
import { AccountDeletionIdentityService } from './account-deletion-identity.service.js';
import { AccountDeletionNotificationDataService } from './account-deletion-notification-data.service.js';
import { AccountDeletionPersonalDataService } from './account-deletion-personal-data.service.js';
import { AccountDeletionService } from './account-deletion.service.js';
import { GuestAccountExpiryService } from './guest-account-expiry.service.js';

@Module({
  imports: [AuthModule, RoomsModule, SocialModule, RoomLiveKitModule, MediaLibraryModule, MessageAttachmentsModule, SharedBrowserModule],
  controllers: [AccountDeletionController, GuestAccountClearController],
  providers: [
    AccountDeletionService,
    AccountDeletionIdentityService,
    AccountDeletionPersonalDataService,
    AccountDeletionNotificationDataService,
    GuestAccountExpiryService,
  ],
})
export class AccountDeletionModule {}
