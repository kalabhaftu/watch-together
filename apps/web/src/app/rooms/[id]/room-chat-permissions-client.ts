import {
  readRoomChatPermissions,
  type RoomChatPermissions,
} from '../../../../../../packages/contracts/room-chat-permissions';
import { roomRequest, RoomRequestError } from '../../room-request';

const CHANGED = 'watch:room-chat-permissions-changed';

export async function getRoomChatPermissions(roomId: string): Promise<RoomChatPermissions> {
  const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/chat-permissions`, 'GET');
  const permissions = readRoomChatPermissions(result);
  if (!permissions) throw new RoomRequestError('The chat permissions service returned an unexpected response.', 502);
  return permissions;
}

export async function updateRoomChatPermissions(roomId: string, chatEnabled: boolean): Promise<RoomChatPermissions> {
  const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/chat-permissions`, 'PUT', { chatEnabled });
  const permissions = readRoomChatPermissions(result);
  if (!permissions) throw new RoomRequestError('The chat permissions service returned an unexpected response.', 502);
  window.dispatchEvent(new CustomEvent(CHANGED, { detail: roomId }));
  return permissions;
}

export function onRoomChatPermissionsChanged(roomId: string, callback: () => void): () => void {
  const listener = (event: Event) => {
    if (event instanceof CustomEvent && event.detail === roomId) callback();
  };
  window.addEventListener(CHANGED, listener);
  return () => window.removeEventListener(CHANGED, listener);
}
