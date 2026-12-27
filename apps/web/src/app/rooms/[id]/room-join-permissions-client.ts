import { readRoomJoinPermissions, type RoomJoinPermissions } from '../../../../../../packages/contracts/room-join-permissions';
import { roomRequest, RoomRequestError } from '../../room-request';

async function requestPermissions(roomId: string, friendsOnly?: boolean): Promise<RoomJoinPermissions> {
  const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/join-permissions`,
    friendsOnly === undefined ? 'GET' : 'PUT', friendsOnly === undefined ? undefined : { friendsOnly });
  const permissions = readRoomJoinPermissions(result);
  if (!permissions) throw new RoomRequestError('The room join permissions service returned an unexpected response.', 502);
  return permissions;
}

export function getRoomJoinPermissions(roomId: string): Promise<RoomJoinPermissions> {
  return requestPermissions(roomId);
}

export function updateRoomJoinPermissions(roomId: string, friendsOnly: boolean): Promise<RoomJoinPermissions> {
  return requestPermissions(roomId, friendsOnly);
}
