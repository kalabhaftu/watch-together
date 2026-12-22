import { parsePlaybackCommandBody } from './playback-proxy';
import type { ProxyValidationResult } from './room-proxy-utils';
import type { RoomRoute } from './room-route-shape';
import { parseRoomCreateBody, parseRoomJoinBody } from './room-directory-proxy';
import { parseChatSendBody, parseChatTypingBody } from './room-chat-proxy';
import { parseInviteBody } from './room-invite-proxy';
import { parseQueueMutationBody } from './queue-proxy';
import { parseWatchlistCreateBody } from './watchlist-proxy';
import { parseRoomMetadataBody } from './room-metadata-proxy';
import { parseRoomLockBody } from './room-lock-proxy';
import { parseRoomOwnershipBody } from './room-ownership-proxy';
import { parseRoomCapacityBody } from './room-capacity-proxy';
import { parseRoomPasswordBody } from './room-password-proxy';
import { parseRoomFavoriteBody } from './room-favorites-proxy';
import { parseRoomReactionMutationBody } from './room-reactions-proxy';
import { parseRoomMessageEditBody } from './room-message-mutation-proxy';

async function hasNonEmptyBodyStream(request: Request): Promise<boolean> {
  if (!request.body) return false;

  // Next can wrap an empty POST in a stream. Reject the first byte without buffering a payload.
  const reader = request.body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return false;
      if (value.byteLength > 0) {
        await reader.cancel();
        return true;
      }
    }
  } catch {
    return true;
  } finally {
    reader.releaseLock();
  }
}

export async function hasRoomLeaveBody(request: Request): Promise<boolean> {
  if (request.headers.has('content-type')) return true;
  return hasNonEmptyBodyStream(request);
}

export async function hasRoomInviteRevocationBody(request: Request): Promise<boolean> {
  return hasNonEmptyBodyStream(request);
}

export function hasRoomJsonBody(route: RoomRoute): boolean {
  return [
    'create', 'join', 'invite', 'metadata-update', 'chat-send', 'chat-message-update', 'chat-typing', 'message-reaction-update', 'playback-command',
    'queue-create', 'queue-next', 'queue-remove', 'queue-move', 'watchlist-create', 'lock-update', 'ownership-transfer', 'capacity-update', 'password-update', 'favorite-update',
  ].includes(route.kind);
}

export function parseRoomRequestBody(route: RoomRoute, value: Record<string, unknown>): ProxyValidationResult<unknown> {
  switch (route.kind) {
    case 'create':
      return parseRoomCreateBody(value);
    case 'join':
      return parseRoomJoinBody(value);
    case 'invite':
      return parseInviteBody(value);
    case 'metadata-update':
      return parseRoomMetadataBody(value);
    case 'lock-update':
      return parseRoomLockBody(value);
    case 'ownership-transfer':
      return parseRoomOwnershipBody(value);
    case 'capacity-update':
      return parseRoomCapacityBody(value);
    case 'password-update':
      return parseRoomPasswordBody(value);
    case 'favorite-update':
      return parseRoomFavoriteBody(value);
    case 'chat-send':
      return parseChatSendBody(value);
    case 'chat-message-update':
      return parseRoomMessageEditBody(value);
    case 'chat-typing':
      return parseChatTypingBody(value);
    case 'message-reaction-update':
      return parseRoomReactionMutationBody(value);
    case 'playback-command':
      return parsePlaybackCommandBody(value);
    case 'queue-create':
    case 'queue-next':
    case 'queue-remove':
    case 'queue-move':
      return parseQueueMutationBody(route.kind, value);
    case 'watchlist-create': {
      const input = parseWatchlistCreateBody(value);
      return input
        ? { ok: true, value: input }
        : { ok: false, message: 'Use a valid HTTPS media URL and an optional plain-text title under 120 characters.' };
    }
    default:
      return { ok: false, message: 'Send valid room information as JSON.' };
  }
}
