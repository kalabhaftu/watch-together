import { ID_PATTERN } from './room-proxy-utils';

export type RoomMemberRemovalRoute = {
  path: string;
  kind: 'member-remove';
  roomId: string;
  memberId: string;
};

export function matchRoomMemberRoute(method: string, segments: string[]): RoomMemberRemovalRoute | null {
  if (
    method !== 'DELETE' || segments.length !== 3 || segments[1] !== 'members' ||
    !ID_PATTERN.test(segments[0] ?? '') || !ID_PATTERN.test(segments[2] ?? '')
  ) return null;

  const roomId = segments[0]!.toLowerCase();
  const memberId = segments[2]!.toLowerCase();
  return { path: `/rooms/${roomId}/members/${memberId}`, kind: 'member-remove', roomId, memberId };
}

export function roomMemberRemovalRequestHasBody(contentType: string | null, hasBody: boolean): boolean {
  return contentType !== null || hasBody;
}

export function isRoomMemberRemovalSuccess(status: number): boolean {
  return status === 204;
}
