import { readRoomFromResponse, type RoomSummary } from '../room-contracts';
import { RoomRequestError, roomRequest } from '../room-request';

const ROOM_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function setRoomFavorite(roomId: string, favorite: boolean): Promise<RoomSummary> {
  if (!ROOM_ID_PATTERN.test(roomId) || typeof favorite !== 'boolean') {
    throw new RoomRequestError('This room favorite could not be identified.', 400);
  }

  const response = await roomRequest(
    `/api/rooms/${encodeURIComponent(roomId)}/favorite`,
    'PATCH',
    { favorite },
  );
  const room = readRoomFromResponse(response);
  if (!room || room.id.toLowerCase() !== roomId.toLowerCase() || room.isFavorite !== favorite) {
    throw new RoomRequestError('The room service returned an unexpected favorite response.', 502);
  }
  return room;
}
