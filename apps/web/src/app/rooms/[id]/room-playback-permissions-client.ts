import {
  readRoomPlaybackPermissions,
  type RoomPlaybackPermissions,
} from '../../../../../../packages/contracts/room-playback-permissions';
import { roomRequest, RoomRequestError } from '../../room-request';

const PERMISSIONS_CHANGED = 'watch:room-playback-permissions-changed';

export async function getRoomPlaybackPermissions(roomId: string): Promise<RoomPlaybackPermissions> {
  const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/playback-permissions`, 'GET');
  const permissions = readRoomPlaybackPermissions(result);
  if (!permissions) throw new RoomRequestError('The playback permissions service returned an unexpected response.', 502);
  return permissions;
}

export async function updateRoomPlaybackPermissions(
  roomId: string,
  memberPlaybackEnabled: boolean,
): Promise<RoomPlaybackPermissions> {
  const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/playback-permissions`, 'PUT', {
    memberPlaybackEnabled,
  });
  const permissions = readRoomPlaybackPermissions(result);
  if (!permissions) throw new RoomRequestError('The playback permissions service returned an unexpected response.', 502);
  window.dispatchEvent(new CustomEvent(PERMISSIONS_CHANGED, { detail: roomId }));
  return permissions;
}

export function onRoomPlaybackPermissionsChanged(roomId: string, callback: () => void): () => void {
  const listener = (event: Event) => {
    if (event instanceof CustomEvent && event.detail === roomId) callback();
  };
  window.addEventListener(PERMISSIONS_CHANGED, listener);
  return () => window.removeEventListener(PERMISSIONS_CHANGED, listener);
}
