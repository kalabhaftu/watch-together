import { ID_PATTERN } from './room-proxy-utils';
import { matchRoomMemberRoute } from './room-members-proxy';
import { matchRoomBanRoute } from './room-bans-route-proxy';
import { matchRoomLockRoute } from './room-lock-proxy';
import { matchRoomCapacityRoute } from './room-capacity-proxy';
import { matchRoomPasswordRoute } from './room-password-proxy';
import { matchRoomOwnershipRoute } from './room-ownership-proxy';
import { matchRoomInviteManagementRoute } from './room-invite-management-proxy';
import { matchRoomFavoriteRoute } from './room-favorites-proxy';
import { matchWatchlistRoute } from './watchlist-proxy';
import { isYouTubeVideoId } from '../../../../../../packages/contracts/youtube-playback';

export type RoomRouteKind =
  | 'list'
  | 'create'
  | 'join'
  | 'detail'
  | 'metadata-update'
  | 'room-presence'
  | 'room-call-state'
  | 'livekit-token'
  | 'playback-stream-token'
  | 'playback-stream-stop'
  | 'invite'
  | 'leave'
  | 'chat-list'
  | 'chat-search'
  | 'activity-list'
  | 'chat-send'
  | 'chat-message-update'
  | 'chat-message-delete'
  | 'message-pins-list'
  | 'message-pin'
  | 'message-unpin'
  | 'chat-typing'
  | 'message-reactions-list'
  | 'message-reaction-update'
  | 'playback'
  | 'youtube-eligibility'
  | 'playback-command'
  | 'playback-complete'
  | 'playback-events'
  | 'queue'
  | 'queue-create'
  | 'queue-next'
  | 'queue-remove'
  | 'queue-move'
  | 'watchlist-list'
  | 'watchlist-create'
  | 'watchlist-remove'
  | 'watchlist-update'
  | 'member-remove'
  | 'ban-list'
  | 'ban-create'
  | 'ban-delete'
  | 'lock-update'
  | 'capacity-update'
  | 'password-update'
  | 'favorite-update'
  | 'ownership-transfer'
  | 'invite-list'
  | 'invite-details'
  | 'invite-revoke';

export type RoomRoute = {
  path: string;
  kind: RoomRouteKind;
  roomId?: string;
  itemId?: string;
  memberId?: string;
  bannedUserId?: string;
  messageId?: string;
};

export function matchRoomRoute(method: string, segments: string[]): RoomRoute | null {
  if (segments.length === 0) {
    return method === 'GET' ? { path: '/rooms', kind: 'list' } : method === 'POST' ? { path: '/rooms', kind: 'create' } : null;
  }
  if (segments.length === 1 && segments[0] === 'join' && method === 'POST') {
    return { path: '/rooms/join', kind: 'join' };
  }
  const watchlistRoute = matchWatchlistRoute(method, segments);
  if (watchlistRoute) {
    return {
      path: watchlistRoute.itemId
        ? `/rooms/${watchlistRoute.roomId}/watchlist/${watchlistRoute.itemId}`
        : `/rooms/${watchlistRoute.roomId}/watchlist`,
      kind: watchlistRoute.kind,
      roomId: watchlistRoute.roomId,
      ...(watchlistRoute.itemId ? { itemId: watchlistRoute.itemId } : {}),
    };
  }
  const memberRoute = matchRoomMemberRoute(method, segments);
  if (memberRoute) return memberRoute;
  const banRoute = matchRoomBanRoute(method, segments);
  if (banRoute) return banRoute;
  const lockRoute = matchRoomLockRoute(method, segments);
  if (lockRoute) return lockRoute;
  const capacityRoute = matchRoomCapacityRoute(method, segments);
  if (capacityRoute) return capacityRoute;
  const passwordRoute = matchRoomPasswordRoute(method, segments);
  if (passwordRoute) return passwordRoute;
  const favoriteRoute = matchRoomFavoriteRoute(method, segments);
  if (favoriteRoute) return favoriteRoute;
  const ownershipRoute = matchRoomOwnershipRoute(method, segments);
  if (ownershipRoute) return ownershipRoute;
  const inviteManagementRoute = matchRoomInviteManagementRoute(method, segments);
  if (inviteManagementRoute) {
    return {
      path: inviteManagementRoute.path,
      kind: inviteManagementRoute.kind,
      roomId: inviteManagementRoute.roomId,
      ...(inviteManagementRoute.inviteId ? { itemId: inviteManagementRoute.inviteId } : {}),
    };
  }
  if (segments.length === 1 && ID_PATTERN.test(segments[0] ?? '')) {
    const roomId = segments[0]!.toLowerCase();
    return method === 'GET' ? { path: `/rooms/${roomId}`, kind: 'detail', roomId } : null;
  }
  if (segments.length === 2 && ID_PATTERN.test(segments[0] ?? '')) {
    const roomId = segments[0]!.toLowerCase();
    if (segments[1] === 'activity' && method === 'GET') return { path: `/rooms/${roomId}/activity`, kind: 'activity-list', roomId };
    if (segments[1] === 'metadata' && method === 'PATCH') {
      return { path: `/rooms/${roomId}/metadata`, kind: 'metadata-update', roomId };
    }
    if (segments[1] === 'presence' && method === 'GET') return { path: `/rooms/${roomId}/presence`, kind: 'room-presence', roomId };
    if (segments[1] === 'call-state' && method === 'GET') {
      return { path: `/rooms/${roomId}/call-state`, kind: 'room-call-state', roomId };
    }
    if (segments[1] === 'livekit-token' && method === 'POST') {
      return { path: `/rooms/${roomId}/livekit-token`, kind: 'livekit-token', roomId };
    }
    if (segments[1] === 'playback-stream-token' && method === 'POST') {
      return { path: `/rooms/${roomId}/playback-stream-token`, kind: 'playback-stream-token', roomId };
    }
    if (segments[1] === 'invites' && method === 'POST') return { path: `/rooms/${roomId}/invites`, kind: 'invite', roomId };
    if (segments[1] === 'leave' && method === 'POST') return { path: `/rooms/${roomId}/leave`, kind: 'leave', roomId };
    if (segments[1] === 'messages' && method === 'GET') return { path: `/rooms/${roomId}/messages`, kind: 'chat-list', roomId };
    if (segments[1] === 'messages' && method === 'POST') return { path: `/rooms/${roomId}/messages`, kind: 'chat-send', roomId };
    if (segments[1] === 'message-pins' && method === 'GET') {
      return { path: `/rooms/${roomId}/message-pins`, kind: 'message-pins-list', roomId };
    }
    if (segments[1] === 'message-reactions' && method === 'GET') {
      return { path: `/rooms/${roomId}/message-reactions`, kind: 'message-reactions-list', roomId };
    }
    if (segments[1] === 'message-reactions-v2' && method === 'GET') {
      return { path: `/rooms/${roomId}/message-reactions-v2`, kind: 'message-reactions-list', roomId };
    }
    if (segments[1] === 'playback' && method === 'GET') {
      return { path: `/rooms/${roomId}/playback`, kind: 'playback', roomId };
    }
    if (segments[1] === 'queue') {
      if (method === 'GET') return { path: `/rooms/${roomId}/queue`, kind: 'queue', roomId };
      if (method === 'POST') return { path: `/rooms/${roomId}/queue`, kind: 'queue-create', roomId };
    }
  }
  if (
    segments.length === 5 && ID_PATTERN.test(segments[0] ?? '') && segments[1] === 'playback' &&
    segments[2] === 'youtube' && isYouTubeVideoId(segments[3]) && segments[4] === 'eligibility' && method === 'GET'
  ) {
    const roomId = segments[0]!.toLowerCase();
    return {
      path: `/rooms/${roomId}/playback/youtube/${segments[3]}/eligibility`,
      kind: 'youtube-eligibility',
      roomId,
    };
  }
  if (
    segments.length === 3 && ID_PATTERN.test(segments[0] ?? '') &&
    segments[1] === 'messages' && segments[2] === 'search' && method === 'GET'
  ) {
    const roomId = segments[0]!.toLowerCase();
    return { path: `/rooms/${roomId}/messages/search`, kind: 'chat-search', roomId };
  }
  if (segments.length === 4 && ID_PATTERN.test(segments[0] ?? '') &&
    segments[1] === 'messages' && ID_PATTERN.test(segments[2] ?? '') &&
    segments[3] === 'reaction' && method === 'PATCH') {
    const roomId = segments[0]!.toLowerCase();
    const messageId = segments[2]!.toLowerCase();
    return {
      path: `/rooms/${roomId}/messages/${messageId}/reaction`,
      kind: 'message-reaction-update',
      roomId,
      messageId,
    };
  }
  if (segments.length === 3 && ID_PATTERN.test(segments[0] ?? '') &&
    segments[1] === 'messages' && ID_PATTERN.test(segments[2] ?? '')) {
    const roomId = segments[0]!.toLowerCase();
    const messageId = segments[2]!.toLowerCase();
    const kind = method === 'PATCH'
      ? 'chat-message-update'
      : method === 'DELETE'
        ? 'chat-message-delete'
        : null;
    if (kind) return { path: `/rooms/${roomId}/messages/${messageId}`, kind, roomId, messageId };
  }
  if (segments.length === 3 && ID_PATTERN.test(segments[0] ?? '') &&
    segments[1] === 'message-pins' && ID_PATTERN.test(segments[2] ?? '')) {
    const roomId = segments[0]!.toLowerCase();
    const messageId = segments[2]!.toLowerCase();
    const kind = method === 'POST' ? 'message-pin' : method === 'DELETE' ? 'message-unpin' : null;
    if (kind) return { path: `/rooms/${roomId}/message-pins/${messageId}`, kind, roomId, messageId };
  }
  if (segments.length === 3 && ID_PATTERN.test(segments[0] ?? '')) {
    const roomId = segments[0]!.toLowerCase();
    if (segments[1] === 'playback-stream' && segments[2] === 'stop' && method === 'POST') {
      return { path: `/rooms/${roomId}/playback-stream/stop`, kind: 'playback-stream-stop', roomId };
    }
    if (segments[1] === 'chat' && segments[2] === 'typing' && method === 'POST') {
      return { path: `/rooms/${roomId}/chat/typing`, kind: 'chat-typing', roomId };
    }
    if (segments[1] === 'playback' && segments[2] === 'command' && method === 'POST') {
      return { path: `/rooms/${roomId}/playback/command`, kind: 'playback-command', roomId };
    }
    if (segments[1] === 'playback' && segments[2] === 'complete' && method === 'POST') {
      return { path: `/rooms/${roomId}/playback/complete`, kind: 'playback-complete', roomId };
    }
    if (segments[1] === 'playback' && segments[2] === 'events' && method === 'GET') {
      return { path: `/rooms/${roomId}/playback/events`, kind: 'playback-events', roomId };
    }
    if (segments[1] === 'queue' && segments[2] === 'next' && method === 'POST') {
      return { path: `/rooms/${roomId}/queue/next`, kind: 'queue-next', roomId };
    }
  }
  if (segments.length === 4 && ID_PATTERN.test(segments[0] ?? '') && ID_PATTERN.test(segments[2] ?? '') && segments[1] === 'queue') {
    const roomId = segments[0]!.toLowerCase();
    const itemId = segments[2]!.toLowerCase();
    if (segments[3] === 'remove' && method === 'POST') {
      return { path: `/rooms/${roomId}/queue/${itemId}/remove`, kind: 'queue-remove', roomId, itemId };
    }
    if (segments[3] === 'move' && method === 'POST') {
      return { path: `/rooms/${roomId}/queue/${itemId}/move`, kind: 'queue-move', roomId, itemId };
    }
  }
  return null;
}
