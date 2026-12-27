import { readRoomModerators, type RoomModerators } from '../../../../../../packages/contracts/room-moderators';
import { roomRequest, RoomRequestError } from '../../room-request';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

async function requestModerators(roomId: string, userId?: string, enabled?: boolean): Promise<RoomModerators> {
  if (!ID.test(roomId) || (userId !== undefined && !ID.test(userId))) throw new RoomRequestError('Invalid room or member.', 400);
  const result = await roomRequest(`/api/rooms/${roomId}/moderators${userId ? `/${userId}` : ''}`,
    userId ? 'PUT' : 'GET', userId ? { enabled } : undefined);
  return readRoomModerators(result) ?? (() => { throw new RoomRequestError('Invalid room moderation response.', 502); })();
}

export function getRoomModerators(roomId: string): Promise<RoomModerators> {
  return requestModerators(roomId);
}

export function updateRoomModerator(roomId: string, userId: string, enabled: boolean): Promise<RoomModerators> {
  return requestModerators(roomId, userId, enabled);
}
