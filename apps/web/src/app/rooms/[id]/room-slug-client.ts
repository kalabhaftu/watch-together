import { readRoomSlugResponse, readRoomSlugUpdate } from '../../../../../../packages/contracts/room-slug';
import { roomRequest, RoomRequestError } from '../../room-request';

export async function getRoomSlug(roomId: string) {
  const result = readRoomSlugResponse(await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/slug`, 'GET'));
  if (!result) throw new RoomRequestError('The room link service returned an unexpected response.', 502);
  return result;
}

export async function updateRoomSlug(roomId: string, slug: string | null) {
  const input = readRoomSlugUpdate({ slug });
  if (!input) throw new RoomRequestError('Enter a valid room link.', 400);
  const result = readRoomSlugResponse(await roomRequest(
    `/api/rooms/${encodeURIComponent(roomId)}/slug`, 'PATCH', input,
  ));
  if (!result || result.slug !== input.slug) {
    throw new RoomRequestError('The room link update could not be confirmed.', 502);
  }
  return result;
}
