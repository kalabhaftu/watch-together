import { readRoomFromResponse, type RoomSummary } from '../../room-contracts';
import { roomRequest, RoomRequestError } from '../../room-request';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function transferRoomOwnership(roomId: string, userId: string): Promise<RoomSummary> {
  if (!UUID_PATTERN.test(roomId) || !UUID_PATTERN.test(userId) || roomId.toLowerCase() === userId.toLowerCase()) {
    throw new RoomRequestError('Choose a valid room member to receive ownership.', 400);
  }

  const result = await roomRequest(
    `/api/rooms/${encodeURIComponent(roomId)}/owner`,
    'PATCH',
    { userId: userId.toLowerCase() },
  );
  const room = readRoomFromResponse(result);
  if (
    !room || room.id.toLowerCase() !== roomId.toLowerCase() ||
    room.ownerId.toLowerCase() !== userId.toLowerCase() || room.role.toLowerCase() !== 'member'
  ) {
    throw new RoomRequestError('The room service returned an unexpected ownership response.', 502);
  }
  return room;
}
