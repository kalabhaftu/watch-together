import { getDesktopRoomChatPermissions, setDesktopRoomChatPermissions } from './desktop-room-chat-permissions-client';
import { useDesktopRoomPermissionResource } from './useDesktopRoomPermissionResource';

export function useDesktopRoomChatPermissions(roomId: string) {
  return useDesktopRoomPermissionResource(
    roomId, 'chat', getDesktopRoomChatPermissions, setDesktopRoomChatPermissions,
  );
}
