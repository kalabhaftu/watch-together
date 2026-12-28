import { notificationFcmDevices, notificationFcmOutbox } from './notification-fcm.schema.js';
import { authChallenges, authEmailOutbox, sessions } from './auth.schema.js';
import { directMessageReactions } from './direct-message-reactions.schema.js';
import { directMessagePins } from './direct-message-pins.schema.js';
import { directCalls } from './direct-calls.schema.js';
import {
  directConversations,
  directMessages,
  directMessageReadPositions,
  friendRequests,
  friendships,
  userBlocks,
} from './social.schema.js';
import { roomTargetedInvitations } from './room-targeted-invitations.schema.js';
import { roomMessageReactions } from './room-reactions.schema.js';
import { roomMessageReports } from './room-message-reports.schema.js';
import { roomReportEscalations } from './room-report-escalations.schema.js';
import { profilePhotos, profiles, users } from './identity.schema.js';
import { roomInvites, roomMembers, roomMessages, rooms, userPresence } from './rooms.schema.js';
import { roomCovers } from './room-covers.schema.js';
import { roomPresenceSessions } from './room-presence.schema.js';
import { recentParticipants } from './recent-participants.schema.js';
import { roomPlayActivities } from './room-play-activities.schema.js';
import { roomScreenings, roomScreeningRsvps } from './room-screenings.schema.js';
import { roomQueueSuggestions } from './room-queue-suggestions.schema.js';
import { roomPlayback, roomQueueItems } from './playback.schema.js';
import { roomPlaybackRequests } from './room-playback-requests.schema.js';
import { roomWatchlistItems, userWatchHistory, userWatchlistItems } from './watchlists.schema.js';
import { notificationPushOutbox, notificationPushSubscriptions } from './notification-push.schema.js';
import { userNotificationPreferences, userNotifications } from './notifications.schema.js';
import { mediaAssets, mediaUploadParts, mediaUploadSessions } from './media-library.schema.js';
import { mediaAssetMetadata, mediaAssetRenditions, mediaProcessingJobs } from './media-processing.schema.js';
import { mediaAssetSubtitles } from './media-subtitles.schema.js';
import { roomMediaShares } from './room-media.schema.js';
import { roomQueueSubtitles } from './room-queue-subtitles.schema.js';
import { messageAttachments } from './message-attachments.schema.js';
import { sharedBrowserGatewayGrants, sharedBrowserSessions } from './shared-browser.schema.js';
import { sharedBrowserGatewayActivity } from './shared-browser-activity.schema.js';
import { adminBrowserTerminations } from './admin-browser-terminations.schema.js';
import { adminMediaStorageLimitAudit, adminMediaStoragePolicy } from './admin-media-storage-limit.schema.js';
import { adminUserSessionRevocations } from './admin-user-session-revocations.schema.js';
import { adminFeatureFlagEvents, adminFeatureFlags } from './admin-feature-flags.schema.js';
import { adminRoomSuspensionEvents, adminRoomSuspensions } from './admin-room-suspensions.schema.js';
import { roomMessagePlaybackTimes } from './room-message-playback-times.schema.js';
import { roomPlaybackActivities } from './room-playback-activity.schema.js';
import { roomSlugs } from './room-slugs.schema.js';
import { roomMediaPickStates, roomMediaPicks } from './room-media-picks.schema.js';

export const schema = {
  recentParticipants,
  notificationFcmDevices,
  notificationFcmOutbox,
  users,
  profiles,
  profilePhotos,
  notificationPushSubscriptions,
  notificationPushOutbox,
  userNotificationPreferences,
  userNotifications,
  friendRequests,
  friendships,
  userBlocks,
  directConversations,
  directCalls,
  directMessages,
  directMessageReactions,
  directMessagePins,
  directMessageReadPositions,
  sessions,
  authChallenges,
  authEmailOutbox,
  rooms,
  roomCovers,
  userPresence,
  roomPresenceSessions,
  roomPlayActivities,
  roomScreenings,
  roomScreeningRsvps,
  roomQueueSuggestions,
  roomMembers,
  roomMessages,
  roomMessageReactions,
  roomMessageReports,
  roomReportEscalations,
  roomInvites,
  roomTargetedInvitations,
  roomQueueItems,
  roomWatchlistItems,
  userWatchlistItems,
  userWatchHistory,
  roomPlayback,
  roomPlaybackRequests,
  mediaAssets,
  mediaAssetMetadata,
  mediaAssetRenditions,
  mediaProcessingJobs,
  mediaAssetSubtitles,
  mediaUploadSessions,
  mediaUploadParts,
  roomMediaShares,
  roomQueueSubtitles,
  messageAttachments,
  sharedBrowserSessions,
  sharedBrowserGatewayGrants,
  sharedBrowserGatewayActivity,
  adminBrowserTerminations,
  adminMediaStoragePolicy,
  adminMediaStorageLimitAudit,
  adminUserSessionRevocations,
  adminFeatureFlags,
  adminFeatureFlagEvents,
  adminRoomSuspensions,
  adminRoomSuspensionEvents,
  roomMessagePlaybackTimes,
  roomPlaybackActivities,
  roomSlugs,
  roomMediaPickStates,
  roomMediaPicks,
};
