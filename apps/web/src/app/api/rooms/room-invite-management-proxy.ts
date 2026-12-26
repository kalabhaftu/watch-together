import { readActiveRoomInvites, readRoomInviteDetails } from '../../room-invite-management-contract';
import { ID_PATTERN } from './room-proxy-utils';

export type RoomInviteManagementRoute = {
  path: string;
  kind: 'invite-list' | 'invite-details' | 'invite-revoke';
  roomId: string;
  inviteId?: string;
};

export function matchRoomInviteManagementRoute(method: string, segments: string[]): RoomInviteManagementRoute | null {
  if (segments.length === 2 && ID_PATTERN.test(segments[0] ?? '') && segments[1] === 'invites' && method === 'GET') {
    const roomId = segments[0]!.toLowerCase();
    return { path: `/rooms/${roomId}/invites`, kind: 'invite-list', roomId };
  }
  if (segments.length === 3 && ID_PATTERN.test(segments[0] ?? '') && segments[1] === 'invites' &&
    segments[2] === 'details' && method === 'GET') {
    const roomId = segments[0]!.toLowerCase();
    return { path: `/rooms/${roomId}/invites/details`, kind: 'invite-details', roomId };
  }
  if (
    segments.length === 3 && ID_PATTERN.test(segments[0] ?? '') && segments[1] === 'invites' &&
    ID_PATTERN.test(segments[2] ?? '') && method === 'DELETE'
  ) {
    const roomId = segments[0]!.toLowerCase();
    const inviteId = segments[2]!.toLowerCase();
    return { path: `/rooms/${roomId}/invites/${inviteId}`, kind: 'invite-revoke', roomId, inviteId };
  }
  return null;
}

export function readRoomInviteManagementList(value: unknown) {
  const invites = readActiveRoomInvites(value);
  return invites ? { invites } : null;
}

export function readRoomInviteManagementDetails(value: unknown) {
  const invites = readRoomInviteDetails(value);
  return invites ? { invites } : null;
}

export function isRoomInviteRevocationSuccess(status: number): boolean {
  return status === 204;
}
