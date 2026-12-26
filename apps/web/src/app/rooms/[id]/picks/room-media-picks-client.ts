import {
  readRoomMediaPicks, readRoomMediaPicksUpdate, type RoomMediaPicksUpdate,
} from '../../../../../../../packages/contracts/room-media-picks';
import { roomRequest, RoomRequestError } from '../../../room-request';

const ALLOW_LOCALHOST = process.env.NODE_ENV === 'development';

export async function getRoomMediaPicks(roomId: string) {
  const result = readRoomMediaPicks(await roomRequest(
    `/api/rooms/${encodeURIComponent(roomId)}/media-picks`, 'GET',
  ), roomId, ALLOW_LOCALHOST);
  if (!result) throw new RoomRequestError('Room picks returned an unexpected response.', 502);
  return result;
}

export async function saveRoomMediaPicks(roomId: string, update: RoomMediaPicksUpdate) {
  const input = readRoomMediaPicksUpdate(update);
  if (!input) throw new RoomRequestError('Choose up to 30 unique items.', 400);
  const result = readRoomMediaPicks(await roomRequest(
    `/api/rooms/${encodeURIComponent(roomId)}/media-picks`, 'PUT', input,
  ), roomId, ALLOW_LOCALHOST);
  if (!result || !result.canManage || result.revision <= input.expectedRevision ||
    result.items.length !== input.itemIds.length || result.items.some((item, index) => item.id !== input.itemIds[index])) {
    throw new RoomRequestError('The picks update could not be confirmed.', 502);
  }
  return result;
}
