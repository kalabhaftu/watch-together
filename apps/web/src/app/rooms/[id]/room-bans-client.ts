import {
  readRoomBanPage,
  type RoomBanPage,
} from '../../../../../../packages/contracts/room-bans';
import { roomRequest, RoomRequestError } from '../../room-request';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function roomBanPath(roomId: string, userId?: string): string {
  if (!UUID_PATTERN.test(roomId) || (userId !== undefined && !UUID_PATTERN.test(userId))) {
    throw new RoomRequestError('This room account could not be identified.', 400);
  }
  const path = `/api/rooms/${encodeURIComponent(roomId)}/bans`;
  return userId === undefined ? path : `${path}/${encodeURIComponent(userId)}`;
}

export async function getRoomBans(roomId: string, cursor?: string | null): Promise<RoomBanPage> {
  const query = new URLSearchParams({ limit: '50' });
  if (cursor) query.set('cursor', cursor);
  const payload = await roomRequest(`${roomBanPath(roomId)}?${query}`, 'GET');
  const bans = readRoomBanPage(payload);
  if (!bans) throw new RoomRequestError('The room service returned an unexpected ban list.', 502);
  return bans;
}

async function sendRoomBanMutation(roomId: string, userId: string, method: 'POST' | 'DELETE'): Promise<void> {
  const result = await roomRequest(roomBanPath(roomId, userId), method);
  if (result !== null) {
    throw new RoomRequestError('The room service returned an unexpected response.', 502);
  }
}

export function banRoomMember(roomId: string, userId: string): Promise<void> {
  return sendRoomBanMutation(roomId, userId, 'POST');
}

export function unbanRoomMember(roomId: string, userId: string): Promise<void> {
  return sendRoomBanMutation(roomId, userId, 'DELETE');
}
