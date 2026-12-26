import { readRoomTitleColor, readRoomTitleColorUpdate } from '../../../../../../packages/contracts/room-title-color';
import { roomRequest, RoomRequestError } from '../../room-request';

function pathFor(roomId: string) {
  return `/api/rooms/${encodeURIComponent(roomId.toLowerCase())}/title-color`;
}

export async function getRoomTitleColor(roomId: string) {
  const normalizedId = roomId.toLowerCase();
  const result = readRoomTitleColor(await roomRequest(pathFor(normalizedId), 'GET'), normalizedId);
  if (!result) throw new RoomRequestError('The room title color response was invalid.', 502);
  return result;
}

export async function updateRoomTitleColor(roomId: string, color: string | null) {
  const input = readRoomTitleColorUpdate({ color });
  if (!input) throw new RoomRequestError('Enter a valid six-digit hex color.', 400);
  const normalizedId = roomId.toLowerCase();
  const result = readRoomTitleColor(await roomRequest(pathFor(normalizedId), 'PATCH', input), normalizedId);
  if (!result || !result.canManage || result.color !== input.color) {
    throw new RoomRequestError('The room title color update could not be confirmed.', 502);
  }
  return result;
}
