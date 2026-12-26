import { readRoomChatClearResponse } from '../../../../../../packages/contracts/room-chat-clear';
import { roomRequest, RoomRequestError } from '../../room-request';

export async function clearRoomChat(roomId: string, username: string | null) {
  const result = readRoomChatClearResponse(await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/chat-clear`, 'POST', { username }));
  if (!result) throw new RoomRequestError('Unexpected response. Review chat before retrying.', 502);
  return result;
}
