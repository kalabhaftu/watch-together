import { Module } from '@nestjs/common';
import { AccountController } from './account.controller.js';
import { AccountDiscoveryPrivacyController } from './account-discovery-privacy.controller.js';
import { AccountDiscoveryPrivacyService } from './account-discovery-privacy.service.js';
import { AccountEmailChangeController } from './account-email-change.controller.js';
import { AccountEmailChangeService } from './account-email-change.service.js';
import { AuthController } from './auth.controller.js';
import { GuestAccountController } from './guest-account.controller.js';
import { GuestAccountService } from './guest-account.service.js';
import { AuthService } from './auth.service.js';
import { AccountRegistrationService } from './account-registration.service.js';
import { AccountSettingsService } from './account-settings.service.js';
import { EmailDeliveryService } from './email-delivery.service.js';
import { AuthRateLimiter } from './rate-limiter.js';
import { PasswordResetService } from './password-reset.service.js';
import { EmailOutboxService } from './email-outbox.service.js';
import { AccountSessionsController } from './account-sessions.controller.js';
import { AccountSessionsService } from './account-sessions.service.js';
import { AccountExportController } from './account-export.controller.js';
import { AccountExportService } from './account-export.service.js';
import { AccountExportIdentityCollectorService } from './account-export-identity-collector.service.js';
import { AccountExportBlocksCollectorService } from './account-export-blocks-collector.service.js';
import { AccountExportDirectMessagesCollectorService } from './account-export-direct-messages-collector.service.js';
import { AccountExportDirectCallsCollectorService } from './account-export-direct-calls-collector.service.js';
import { AccountExportDirectReactionsCollectorService } from './account-export-direct-reactions-collector.service.js';
import { AccountExportRoomReportsCollectorService } from './account-export-room-reports-collector.service.js';
import { AccountExportReportEscalationsCollectorService } from './account-export-report-escalations-collector.service.js';
import { AccountExportFriendRequestsCollectorService } from './account-export-friend-requests-collector.service.js';
import { AccountExportFriendshipsCollectorService } from './account-export-friendships-collector.service.js';
import { AccountExportSessionsCollectorService } from './account-export-sessions-collector.service.js';
import { AccountExportRoomActivityCollectorService } from './account-export-room-activity-collector.service.js';
import { AccountExportRoomMembershipsCollectorService } from './account-export-room-memberships-collector.service.js';
import { AccountExportRoomMessagesCollectorService } from './account-export-room-messages-collector.service.js';
import { AccountExportRoomReactionsCollectorService } from './account-export-room-reactions-collector.service.js';
import { AccountExportTargetedInvitationsCollectorService } from './account-export-targeted-invitations-collector.service.js';
import { AccountExportSocialCollectorService } from './account-export-social-collector.service.js';
import { AccountExportRoomsCollectorService } from './account-export-rooms-collector.service.js';
import { AccountExportPersonalCollectorService } from './account-export-personal-collector.service.js';
import { AccountExportNotificationsCollectorService } from './account-export-notifications-collector.service.js';
import { AccountExportScreeningsCollectorService } from './account-export-screenings-collector.service.js';

@Module({
  controllers: [AuthController, GuestAccountController, AccountController, AccountDiscoveryPrivacyController, AccountEmailChangeController, AccountSessionsController, AccountExportController],
  providers: [
    AuthService,
    GuestAccountService,
    AccountRegistrationService,
    AuthRateLimiter,
    AccountSettingsService,
    AccountDiscoveryPrivacyService,
    AccountEmailChangeService,
    EmailDeliveryService,
    EmailOutboxService,
    PasswordResetService,
    AccountSessionsService,
    AccountExportService,
    AccountExportIdentityCollectorService,
    AccountExportBlocksCollectorService,
    AccountExportDirectMessagesCollectorService,
    AccountExportDirectCallsCollectorService,
    AccountExportDirectReactionsCollectorService,
    AccountExportRoomReportsCollectorService,
    AccountExportReportEscalationsCollectorService,
    AccountExportFriendRequestsCollectorService,
    AccountExportFriendshipsCollectorService,
    AccountExportSessionsCollectorService,
    AccountExportSocialCollectorService,
    AccountExportRoomActivityCollectorService,
    AccountExportRoomMembershipsCollectorService,
    AccountExportRoomMessagesCollectorService,
    AccountExportRoomReactionsCollectorService,
    AccountExportTargetedInvitationsCollectorService,
    AccountExportRoomsCollectorService,
    AccountExportPersonalCollectorService,
    AccountExportNotificationsCollectorService,
    AccountExportScreeningsCollectorService,
  ],
  exports: [AuthService, AuthRateLimiter],
})
export class AuthModule {}
