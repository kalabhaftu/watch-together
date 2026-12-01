import { roomRequest, RoomRequestError } from '../../room-request';
import { readRoomMetadataResponse } from './room-metadata-contract';

export async function saveRoomMetadata(roomId: string, name: string, description: string) {
  const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/metadata`, 'PATCH', {
    name,
    description,
  });
  const room = readRoomMetadataResponse(result);
  if (!room) throw new RoomRequestError('The room service returned unexpected room information.', 502);
  return room;
}
