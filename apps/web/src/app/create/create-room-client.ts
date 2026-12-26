import { readCreateRoomRequest, type CreateRoomRequest } from '../../../../../packages/contracts/room-create';
import { readRoomFromResponse, type RoomSummary } from '../room-contracts';
import { roomRequest, RoomRequestError } from '../room-request';

export async function createRoomWithVideo(input: CreateRoomRequest): Promise<RoomSummary> {
  const body = readCreateRoomRequest(input, process.env.NODE_ENV === 'development');
  if (!body?.initialSource) throw new RoomRequestError('Enter a room name and a valid video link.', 400);
  const room = readRoomFromResponse(await roomRequest('/api/rooms', 'POST', body));
  if (!room || room.name !== body.name || room.role !== 'owner') {
    throw new RoomRequestError('The room service returned an unexpected response.', 502);
  }
  return room;
}
