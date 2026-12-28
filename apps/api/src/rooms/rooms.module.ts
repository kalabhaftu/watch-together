import { RoomQueueSubtitlesController } from './room-queue-subtitles.controller.js';
import { RoomChatClearController } from './room-chat-clear.controller.js';
import { RoomQueueSubtitlesService } from './room-queue-subtitles.service.js';
import { RoomQueueSubtitleImportController } from './room-queue-subtitle-import.controller.js';
import { SubtitleSearchModule } from '../subtitle-search/subtitle-search.module.js';
import { RoomChatClearService } from './room-chat-clear.service.js';
import { RoomGuestAccessService } from './room-guest-access.service.js';
import { RoomGuestAccessController } from './room-guest-access.controller.js';
import { Module } from '@nestjs/common';
import { RoomHlsRelayController } from './room-hls-relay.controller.js';
import { RoomHlsRelayService } from './room-hls-relay.service.js';
import { RoomPlayActivitiesController } from './room-play-activities.controller.js';
import { RoomPlayActivitiesService } from './room-play-activities.service.js';
import { AuthModule } from '../auth/auth.module.js';
import { MediaLibraryModule } from '../media-library/media-library.module.js';
import { PlaybackController } from './playback.controller.js';
import { PlaybackEventsController } from './playback-events.controller.js';
import { PlaybackService } from './playback.service.js';
import { RoomPlaybackPermissionsController } from './room-playback-permissions.controller.js';
import { RoomPlaybackPermissionsService } from './room-playback-permissions.service.js';
import { RoomBufferingPauseController } from './room-buffering-pause.controller.js';
import { RoomBufferingPauseService } from './room-buffering-pause.service.js';
import { RoomChatPermissionsController } from './room-chat-permissions.controller.js';
import { RoomChatPermissionsService } from './room-chat-permissions.service.js';
import { RoomJoinPermissionsController } from './room-join-permissions.controller.js';
import { RoomJoinPermissionsService } from './room-join-permissions.service.js';
import { RoomModeratorsController } from './room-moderators.controller.js';
import { RoomModeratorsService } from './room-moderators.service.js';
import { RoomMessageReadPositionsController } from './room-message-read-positions.controller.js';
import { RoomMessageReadPositionsService } from './room-message-read-positions.service.js';
import { RoomCoversController } from './room-covers.controller.js';
import { RoomCoversService } from './room-covers.service.js';
import { RoomQueueController } from './room-queue.controller.js';
import { RoomQueueService } from './room-queue.service.js';
import { RoomQueueImportService } from './room-queue-import.service.js';
import { RoomQueueSuggestionsController } from './room-queue-suggestions.controller.js';
import { RoomQueueSuggestionsService } from './room-queue-suggestions.service.js';
import { RoomEventHub } from './room-event-hub.js';
import { RoomActivityController } from './room-activity.controller.js';
import { RoomSlugsController } from './room-slugs.controller.js';
import { RoomSlugsService } from './room-slugs.service.js';
import { RoomPlaybackActivityController } from './room-playback-activity.controller.js';
import { RoomPlaybackActivityService } from './room-playback-activity.service.js';
import { RoomActivityService } from './room-activity.service.js';
import { RoomFavoritesController } from './room-favorites.controller.js';
import { RoomFavoritesService } from './room-favorites.service.js';
import { RoomCapacityController } from './room-capacity.controller.js';
import { RoomCapacityService } from './room-capacity.service.js';
import { RoomPasswordController } from './room-password.controller.js';
import { RoomPasswordAttemptLimiter } from './room-password-attempt-limiter.js';
import { RoomPasswordService } from './room-password.service.js';
import { RoomLinksController } from './room-links.controller.js';
import { RoomInviteManagementController } from './room-invite-management.controller.js';
import { RoomInviteManagementService } from './room-invite-management.service.js';
import { RoomLockController } from './room-lock.controller.js';
import { RoomLockService } from './room-lock.service.js';
import { RoomMessagesController } from './room-messages.controller.js';
import { RoomMessageReadService } from './room-message-read.service.js';
import { RoomMessageMutationsService } from './room-message-mutations.service.js';
import { RoomMessageReportsController } from './room-message-reports.controller.js';
import { RoomMessageReportsService } from './room-message-reports.service.js';
import { RoomMessagePinsController } from './room-message-pins.controller.js';
import { RoomMessagePinsService } from './room-message-pins.service.js';
import { RoomReactionsController } from './room-reactions.controller.js';
import { RoomsController } from './rooms.controller.js';
import { RoomInviteCreationService } from './room-invite-creation.service.js';
import { RoomInviteRedemptionService } from './room-invite-redemption.service.js';
import { RoomInviteAttemptLimiter } from './room-invite-attempt-limiter.js';
import { RoomMessagesService } from './room-messages.service.js';
import { RoomTypingController } from './room-typing.controller.js';
import { RoomTypingService } from './room-typing.service.js';
import { RoomReactionsService } from './room-reactions.service.js';
import { RoomMembersController } from './room-members.controller.js';
import { RoomMembersService } from './room-members.service.js';
import { RoomBansController } from './room-bans.controller.js';
import { RoomBansService } from './room-bans.service.js';
import { RoomTargetedInvitationsController } from './room-targeted-invitations.controller.js';
import { RoomTargetedInvitationsService } from './room-targeted-invitations.service.js';
import { RoomTargetedInvitationResponseService } from './room-targeted-invitation-response.service.js';
import { RoomTargetedInvitationManagementController } from './room-targeted-invitation-management.controller.js';
import { RoomTargetedInvitationManagementService } from './room-targeted-invitation-management.service.js';
import { RoomMetadataController } from './room-metadata.controller.js';
import { RoomMetadataService } from './room-metadata.service.js';
import { RoomOwnershipController } from './room-ownership.controller.js';
import { RoomOwnershipService } from './room-ownership.service.js';
import { RoomsService } from './rooms.service.js';
import { RoomLiveKitModule } from './room-livekit.module.js';
import { RoomLiveKitController } from './room-livekit.controller.js';
import { RoomLiveKitService } from './room-livekit.service.js';
import { WatchlistController } from './watchlist.controller.js';
import { WatchlistService } from './watchlist.service.js';
import { RoomWatchlistTitleService } from './room-watchlist-title.service.js';
import { RoomMediaPicksController } from './room-media-picks.controller.js';
import { RoomMediaPicksService } from './room-media-picks.service.js';
import { RoomAccountDeletionService } from './account-deletion-room-cleanup.service.js';
import { RoomDeletionController } from './room-deletion.controller.js';
import { RoomDeletionService } from './room-deletion.service.js';
import { RoomLifecycleController } from './room-lifecycle.controller.js';
import { RoomLifecycleService } from './room-lifecycle.service.js';
import { RoomChatRetentionService } from './room-chat-retention.service.js';
import { RoomExpiryService } from './room-expiry.service.js';
import { RoomViewerPlayheadsController } from './room-viewer-playheads.controller.js';
import { RoomViewerPlayheadsService } from './room-viewer-playheads.service.js';
import { RoomTitleColorController } from './room-title-color.controller.js';
import { RoomTitleColorService } from './room-title-color.service.js';
import { RoomMediaPlaybackController } from './room-media-playback.controller.js';
import { RoomMediaPlaybackService } from './room-media-playback.service.js';
import { RoomMediaSubtitlesController } from './room-media-subtitles.controller.js';
import { RoomMediaSubtitlesService } from './room-media-subtitles.service.js';
import { YouTubePlaylistController } from './youtube-playlist.controller.js';
import { YouTubePlaylistService } from './youtube-playlist.service.js';
import { YouTubeSearchController } from './youtube-search.controller.js';
import { YouTubeSearchService } from './youtube-search.service.js';
import { YouTubePlaybackEligibilityController } from './youtube-playback-eligibility.controller.js';
import { YouTubePlaybackEligibilityService } from './youtube-playback-eligibility.service.js';
import { YouTubeQuotaService } from './youtube-quota.service.js';
import { SharedBrowserModule } from '../shared-browser/shared-browser.module.js';
import { RoomP2pSignalsController } from './room-p2p-signals.controller.js';
import { RoomP2pSignalsService } from './room-p2p-signals.service.js';

@Module({
  imports: [AuthModule, RoomLiveKitModule, MediaLibraryModule, SharedBrowserModule, SubtitleSearchModule],
  controllers: [
    RoomHlsRelayController,
    RoomP2pSignalsController,
    RoomPlayActivitiesController,
    RoomGuestAccessController,
    RoomsController,
    RoomDeletionController,
    RoomLifecycleController,
    RoomViewerPlayheadsController,
    RoomTitleColorController,
    RoomCapacityController,
    RoomPasswordController,
    RoomLinksController,
    RoomInviteManagementController,
    RoomMessagesController,
    RoomMessageReportsController,
    RoomMessagePinsController,
    RoomTypingController,
    RoomReactionsController,
    RoomMembersController,
    RoomBansController,
    RoomLockController,
    RoomTargetedInvitationsController,
    RoomTargetedInvitationManagementController,
    RoomMetadataController,
    RoomOwnershipController,
    RoomActivityController,
    RoomSlugsController,
    RoomPlaybackActivityController,
    RoomFavoritesController,
    PlaybackController,
    RoomPlaybackPermissionsController,
    RoomBufferingPauseController,
    RoomChatPermissionsController,
    RoomJoinPermissionsController,
    RoomModeratorsController,
    RoomMessageReadPositionsController,
    RoomCoversController,
    RoomQueueSubtitlesController,
    RoomQueueSubtitleImportController,
    RoomChatClearController,
    RoomQueueController,
    RoomQueueSuggestionsController,
    RoomMediaPlaybackController,
    RoomMediaSubtitlesController,
    YouTubePlaylistController,
    YouTubeSearchController,
    YouTubePlaybackEligibilityController,
    PlaybackEventsController,
    WatchlistController,
    RoomMediaPicksController,
    RoomLiveKitController,
  ],
  providers: [
    RoomHlsRelayService,
    RoomP2pSignalsService,
    RoomPlayActivitiesService,
    RoomGuestAccessService,
    RoomsService,
    RoomCapacityService,
    RoomPasswordService,
    RoomPasswordAttemptLimiter,
    RoomInviteCreationService,
    RoomInviteRedemptionService,
    RoomInviteAttemptLimiter,
    RoomInviteManagementService,
    RoomTargetedInvitationsService,
    RoomTargetedInvitationResponseService,
    RoomTargetedInvitationManagementService,
    RoomMetadataService,
    RoomOwnershipService,
    RoomActivityService,
    RoomSlugsService,
    RoomPlaybackActivityService,
    RoomFavoritesService,
    RoomMessagesService,
    RoomMessageReadService,
    RoomMessageMutationsService,
    RoomMessageReportsService,
    RoomMessagePinsService,
    RoomTypingService,
    RoomReactionsService,
    RoomMembersService,
    RoomBansService,
    RoomLockService,
    PlaybackService,
    RoomPlaybackPermissionsService,
    RoomBufferingPauseService,
    RoomChatPermissionsService,
    RoomJoinPermissionsService,
    RoomModeratorsService,
    RoomMessageReadPositionsService,
    RoomCoversService,
    RoomQueueSubtitlesService,
    RoomChatClearService,
    RoomQueueService,
    RoomQueueImportService,
    RoomQueueSuggestionsService,
    RoomMediaPlaybackService,
    RoomMediaSubtitlesService,
    YouTubePlaylistService,
    YouTubeSearchService,
    YouTubePlaybackEligibilityService,
    YouTubeQuotaService,
    RoomEventHub,
    RoomAccountDeletionService,
    RoomDeletionService,
    RoomLifecycleService,
    RoomExpiryService,
    RoomChatRetentionService,
    RoomViewerPlayheadsService,
    RoomTitleColorService,
    WatchlistService,
    RoomWatchlistTitleService,
    RoomMediaPicksService,
    RoomLiveKitService,
  ],
  exports: [RoomEventHub, RoomAccountDeletionService],
})
export class RoomsModule {}
