import { playbackResponse } from './playback-proxy';
import { queueCreateResponse, queueResponse } from './queue-proxy';
import { readChatResponse } from './room-chat-proxy';
import { readInviteResponse } from './room-invite-proxy';
import { createdRoom, roomDetail, roomList, roomPresence } from './room-directory-proxy';
import type { RoomRoute } from './room-route-shape';
import { readWatchlistCreate, readWatchlistList, readWatchlistRemove } from './watchlist-proxy';
import { readRoomMetadataResponse } from './room-metadata-proxy';
import { readRoomLockResponse } from './room-lock-proxy';
import { readRoomOwnershipResponse } from './room-ownership-proxy';
import { readRoomCapacityResponse } from './room-capacity-proxy';
import { readRoomPasswordResponse } from './room-password-proxy';
import { readRoomInviteManagementDetails, readRoomInviteManagementList } from './room-invite-management-proxy';
import { readRoomActivityResponse } from './room-activity-proxy';
import { readRoomFavoriteResponse } from './room-favorites-proxy';
import { readRoomReactionMutationResult, readRoomReactionsResponse } from './room-reactions-proxy';
import type { RoomReactionMutation } from '../../../../../../packages/contracts/room-reactions';
import {
  readRoomLiveKitTokenResponse,
  readRoomPlaybackStreamStopResponse,
  readRoomPlaybackStreamTokenResponse,
} from './room-livekit-proxy';
import type {
  RoomPlaybackStreamStopRequest,
  RoomPlaybackStreamTokenRequest,
} from '../../../../../../packages/contracts/room-livekit';
import { readRoomBanResponse, type RoomBanPagination } from './room-bans-proxy';
import { readRoomMessageMutationResponse } from './room-message-mutation-proxy';
import { readRoomMessageSearchResult } from './room-message-search-proxy';
import {
  readRoomMessagePinMutationResponse,
  readRoomMessagePinsResponse,
} from '../../../../../../packages/contracts/room-message-pins';
import { readYouTubeEmbedEligibility } from '../../../../../../packages/contracts/youtube-playback';
import { readRoomCallState } from '../../../../../../packages/contracts/room-call';

export function readRoomJsonResponse(
  route: RoomRoute,
  payload: unknown,
  origin: string,
  ownershipTargetId?: string,
  activityPagination?: { limit: number; before: string | null } | null,
  favoriteExpected?: boolean,
  reactionMessageIds?: readonly string[],
  reactionMutation?: RoomReactionMutation,
  banPagination?: RoomBanPagination | null,
  chatMessageIds?: readonly string[],
  playbackStreamTokenRequest?: RoomPlaybackStreamTokenRequest,
  playbackStreamStopRequest?: RoomPlaybackStreamStopRequest,
): unknown | null {
  if (route.kind === 'list') {
    const rooms = roomList(payload);
    return rooms ? { rooms } : null;
  }
  if (route.kind === 'detail') return roomDetail(payload);
  if (route.kind === 'metadata-update') return readRoomMetadataResponse(payload);
  if (route.kind === 'lock-update') return route.roomId ? readRoomLockResponse(payload, route.roomId) : null;
  if (route.kind === 'capacity-update') return route.roomId ? readRoomCapacityResponse(payload, route.roomId) : null;
  if (route.kind === 'password-update') return route.roomId ? readRoomPasswordResponse(payload, route.roomId) : null;
  if (route.kind === 'ownership-transfer') {
    return route.roomId && ownershipTargetId
      ? readRoomOwnershipResponse(payload, route.roomId, ownershipTargetId)
      : null;
  }
  if (route.kind === 'invite-list') return readRoomInviteManagementList(payload);
  if (route.kind === 'invite-details') return readRoomInviteManagementDetails(payload);
  if (route.kind === 'ban-list' && banPagination) {
    return readRoomBanResponse(payload, banPagination.limit, banPagination.cursor);
  }
  if (route.kind === 'room-presence') return roomPresence(payload);
  if (route.kind === 'room-call-state') return readRoomCallState(payload);
  if (route.kind === 'youtube-eligibility') return readYouTubeEmbedEligibility(payload);
  if (route.kind === 'livekit-token' && route.roomId) return readRoomLiveKitTokenResponse(payload, route.roomId);
  if (route.kind === 'playback-stream-token' && route.roomId && playbackStreamTokenRequest) {
    return readRoomPlaybackStreamTokenResponse(payload, route.roomId, playbackStreamTokenRequest);
  }
  if (route.kind === 'playback-stream-stop' && playbackStreamStopRequest) {
    return readRoomPlaybackStreamStopResponse(payload);
  }
  if (route.kind === 'create' || route.kind === 'join') return createdRoom(payload);
  if (route.kind === 'chat-list' || route.kind === 'chat-send') {
    return readChatResponse(payload, route.kind, route.roomId!, chatMessageIds);
  }
  if (route.kind === 'chat-search' && route.roomId) {
    return readRoomMessageSearchResult(payload, route.roomId);
  }
  if (route.kind === 'message-pins-list' && route.roomId) {
    return readRoomMessagePinsResponse(payload, route.roomId);
  }
  if ((route.kind === 'message-pin' || route.kind === 'message-unpin') && route.messageId) {
    return readRoomMessagePinMutationResponse(payload, route.messageId, route.kind === 'message-pin');
  }
  if (route.kind === 'chat-message-update' && route.roomId && route.messageId) {
    return readRoomMessageMutationResponse(payload, route.roomId, route.messageId);
  }
  if (route.kind === 'message-reactions-list' && reactionMessageIds) {
    return readRoomReactionsResponse(payload, reactionMessageIds);
  }
  if (route.kind === 'message-reaction-update' && route.messageId && reactionMutation) {
    return readRoomReactionMutationResult(payload, route.messageId, reactionMutation);
  }
  if (route.kind === 'activity-list' && activityPagination) {
    return readRoomActivityResponse(payload, activityPagination.limit, activityPagination.before);
  }
  if (route.kind === 'favorite-update' && route.roomId && favoriteExpected !== undefined) {
    return readRoomFavoriteResponse(payload, route.roomId, favoriteExpected);
  }
  if (route.kind === 'invite') return readInviteResponse(payload, origin);
  if (route.kind === 'playback' || route.kind === 'playback-command' || route.kind === 'playback-complete' || route.kind === 'queue-next') {
    return playbackResponse(payload, route.roomId!);
  }
  if (route.kind === 'queue' || route.kind === 'queue-remove' || route.kind === 'queue-move') {
    return queueResponse(payload, route.roomId!);
  }
  if (route.kind === 'queue-create') return queueCreateResponse(payload, route.roomId!);
  if (route.kind === 'watchlist-list') return readWatchlistList(payload, route.roomId!);
  if (route.kind === 'watchlist-create' || route.kind === 'watchlist-update') return readWatchlistCreate(payload, route.roomId!);
  if (route.kind === 'watchlist-remove') return readWatchlistRemove(payload);
  return null;
}
