import { getDesktopRoomPlaybackPermissions, setDesktopRoomPlaybackPermissions } from './desktop-room-playback-permissions-client';
import { useDesktopRoomPermissionResource } from './useDesktopRoomPermissionResource';

export function useDesktopRoomPlaybackPermissions(roomId: string) {
  return useDesktopRoomPermissionResource(
    roomId, 'playback', getDesktopRoomPlaybackPermissions, setDesktopRoomPlaybackPermissions,
  );
}
