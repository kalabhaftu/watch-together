import type { RoomActivityPagination } from './room-activity-proxy';
import { parseRoomActivityPagination } from './room-activity-proxy';
import type { RoomBanPagination } from './room-bans-proxy';
import { parseRoomBanPagination } from './room-bans-proxy';
import { parseChatPagination } from './room-chat-proxy';
import { parseRoomMessageSearchParams } from './room-message-search-proxy';
import { parseRoomReactionMessageIds } from './room-reactions-proxy';
import type { RoomRoute } from './room-route-shape';
import type { ProxyValidationResult } from './room-proxy-utils';

type RoomProxyQueryResponseMetadata = {
  activityPagination: RoomActivityPagination | null;
  banPagination: RoomBanPagination | null;
  chatMessageIds: string[] | undefined;
  reactionMessageIds: string[] | undefined;
};

export type RoomProxyQuery = {
  upstreamParameters: Array<[string, string]>;
  responseMetadata: RoomProxyQueryResponseMetadata;
};

export type RoomProxyQueryBeforeOrigin = {
  reactionMessageIds: string[] | undefined;
};

export function validateRoomProxyQueryBeforeWriteChecks(
  route: RoomRoute,
  query: URLSearchParams,
): ProxyValidationResult<null> {
  if (query.size === 0) return { ok: true, value: null };

  if (route.kind.startsWith('watchlist-')) {
    return { ok: false, message: 'Watchlist routes do not accept query parameters.' };
  }
  if (route.kind === 'member-remove') {
    return { ok: false, message: 'Room member routes do not accept query parameters.' };
  }
  if (route.kind === 'ban-create' || route.kind === 'ban-delete') {
    return { ok: false, message: 'Room ban mutation routes do not accept query parameters.' };
  }
  if (route.kind === 'chat-message-update' || route.kind === 'chat-message-delete') {
    return { ok: false, message: 'Message routes do not accept query parameters.' };
  }
  if (route.kind === 'message-pins-list' || route.kind === 'message-pin' || route.kind === 'message-unpin') {
    return { ok: false, message: 'Message pin routes do not accept query parameters.' };
  }
  if (route.kind === 'invite-list' || route.kind === 'invite-details' || route.kind === 'invite-revoke') {
    return { ok: false, message: 'Room invitation management routes do not accept query parameters.' };
  }
  return { ok: true, value: null };
}

export function parseRoomProxyQueryBeforeOrigin(
  route: RoomRoute,
  query: URLSearchParams,
): ProxyValidationResult<RoomProxyQueryBeforeOrigin> {
  if (route.kind === 'playback-complete' && query.size > 0) {
    return { ok: false, message: 'Playback completion does not accept query parameters.' };
  }
  if (route.kind === 'lock-update' && query.size > 0) {
    return { ok: false, message: 'Room lock routes do not accept query parameters.' };
  }
  if (route.kind === 'capacity-update' && query.size > 0) {
    return { ok: false, message: 'Room capacity routes do not accept query parameters.' };
  }
  if (route.kind === 'ownership-transfer' && query.size > 0) {
    return { ok: false, message: 'Room ownership routes do not accept query parameters.' };
  }
  if (route.kind === 'password-update' && query.size > 0) {
    return { ok: false, message: 'Room password routes do not accept query parameters.' };
  }
  if (route.kind === 'favorite-update' && query.size > 0) {
    return { ok: false, message: 'Room favorite routes do not accept query parameters.' };
  }
  if (route.kind === 'message-reaction-update' && query.size > 0) {
    return { ok: false, message: 'Message reaction routes do not accept query parameters.' };
  }
  if (route.kind === 'chat-typing' && query.size > 0) {
    return { ok: false, message: 'Typing routes do not accept query parameters.' };
  }
  if (route.kind === 'livekit-token' && query.size > 0) {
    return { ok: false, message: 'This voice access route does not accept query parameters.' };
  }
  if ((route.kind === 'playback-stream-token' || route.kind === 'playback-stream-stop') && query.size > 0) {
    return { ok: false, message: 'Playback stream routes do not accept query parameters.' };
  }
  if (route.kind === 'room-presence' && query.size > 0) {
    return { ok: false, message: 'This room presence route does not accept query parameters.' };
  }
  if (route.kind === 'room-call-state' && query.size > 0) {
    return { ok: false, message: 'This room call route does not accept query parameters.' };
  }

  if (route.kind === 'message-reactions-list') {
    const parsed = parseRoomReactionMessageIds(query);
    if (!parsed.ok) return parsed;
    return { ok: true, value: { reactionMessageIds: parsed.value } };
  }
  return { ok: true, value: { reactionMessageIds: undefined } };
}

export function parseRoomProxyQueryAfterOrigin(
  route: RoomRoute,
  query: URLSearchParams,
  reactionMessageIds: string[] | undefined,
): ProxyValidationResult<RoomProxyQuery> {
  const upstreamParameters: Array<[string, string]> = [];
  const responseMetadata: RoomProxyQueryResponseMetadata = {
    activityPagination: null,
    banPagination: null,
    chatMessageIds: undefined,
    reactionMessageIds,
  };

  if (route.kind === 'chat-list') {
    const pagination = parseChatPagination(query);
    if (!pagination.ok) return pagination;
    if (pagination.value.ids !== null) {
      responseMetadata.chatMessageIds = pagination.value.ids;
      upstreamParameters.push(['ids', pagination.value.ids.join(',')]);
    } else {
      upstreamParameters.push(['limit', String(pagination.value.limit)]);
      if (pagination.value.cursor !== null) upstreamParameters.push(['cursor', pagination.value.cursor]);
      if (pagination.value.after !== null) upstreamParameters.push(['after', pagination.value.after]);
    }
  }
  if (route.kind === 'chat-search') {
    const search = parseRoomMessageSearchParams(query);
    if (!search.ok) return search;
    upstreamParameters.push(['query', search.value.query]);
    upstreamParameters.push(['limit', String(search.value.limit)]);
    if (search.value.cursor) upstreamParameters.push(['cursor', search.value.cursor]);
  }
  if (route.kind === 'message-reactions-list' && reactionMessageIds) {
    upstreamParameters.push(['messageIds', reactionMessageIds.join(',')]);
  }
  if (route.kind === 'activity-list') {
    const pagination = parseRoomActivityPagination(query);
    if (!pagination.ok) return pagination;
    responseMetadata.activityPagination = pagination.value;
    upstreamParameters.push(['limit', String(pagination.value.limit)]);
    if (pagination.value.before !== null) upstreamParameters.push(['before', pagination.value.before]);
  }
  if (route.kind === 'ban-list') {
    const pagination = parseRoomBanPagination(query);
    if (!pagination.ok) return pagination;
    responseMetadata.banPagination = pagination.value;
    upstreamParameters.push(['limit', String(pagination.value.limit)]);
    if (pagination.value.cursor !== null) upstreamParameters.push(['cursor', pagination.value.cursor]);
  }

  return { ok: true, value: { upstreamParameters, responseMetadata } };
}
