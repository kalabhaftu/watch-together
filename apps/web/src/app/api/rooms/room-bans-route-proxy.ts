import { ID_PATTERN } from './room-proxy-utils';

export type RoomBanRoute = {
  path: string;
  kind: 'ban-list' | 'ban-create' | 'ban-delete';
  roomId: string;
  bannedUserId?: string;
};

export function matchRoomBanRoute(method: string, segments: string[]): RoomBanRoute | null {
  if (segments.length !== 2 && segments.length !== 3) return null;
  if (!ID_PATTERN.test(segments[0] ?? '') || segments[1] !== 'bans') return null;

  const roomId = segments[0]!.toLowerCase();
  if (segments.length === 2 && method === 'GET') {
    return { path: `/rooms/${roomId}/bans`, kind: 'ban-list', roomId };
  }
  if (segments.length !== 3 || !ID_PATTERN.test(segments[2] ?? '')) return null;
  const bannedUserId = segments[2]!.toLowerCase();
  if (method === 'POST') {
    return { path: `/rooms/${roomId}/bans/${bannedUserId}`, kind: 'ban-create', roomId, bannedUserId };
  }
  if (method === 'DELETE') {
    return { path: `/rooms/${roomId}/bans/${bannedUserId}`, kind: 'ban-delete', roomId, bannedUserId };
  }
  return null;
}
