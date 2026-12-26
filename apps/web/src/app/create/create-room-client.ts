import { readCreateRoomRequest, type CreateRoomRequest } from '../../../../../packages/contracts/room-create';
import { readRoomFromResponse, type RoomSummary } from '../room-contracts';
import { roomRequest, RoomRequestError } from '../room-request';

export async function createRoom(input: CreateRoomRequest): Promise<RoomSummary> {
  const body = readCreateRoomRequest(input, process.env.NODE_ENV === 'development');
  if (!body) throw new RoomRequestError('Enter a valid room name and video link if provided.', 400);
  const room = readRoomFromResponse(await roomRequest('/api/rooms', 'POST', body));
  if (!room || room.name !== body.name || room.role !== 'owner') {
    throw new RoomRequestError('The room service returned an unexpected response.', 502);
  }
  return room;
}
