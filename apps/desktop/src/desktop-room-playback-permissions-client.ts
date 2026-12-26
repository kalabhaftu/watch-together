import { invoke } from '@tauri-apps/api/core';
import { readRoomPlaybackPermissions, type RoomPlaybackPermissions } from '../../../packages/contracts/room-playback-permissions';

function readResponse(value: unknown): RoomPlaybackPermissions {
  const permissions = readRoomPlaybackPermissions(value);
  if (!permissions) throw new Error('The room service returned an unexpected response.');
  return permissions;
}

export async function getDesktopRoomPlaybackPermissions(roomId: string): Promise<RoomPlaybackPermissions> {
  return readResponse(await invoke<unknown>('desktop_get_room_playback_permissions', { roomId }));
}

export async function setDesktopRoomPlaybackPermissions(roomId: string, memberPlaybackEnabled: boolean): Promise<RoomPlaybackPermissions> {
  const result = readResponse(await invoke<unknown>('desktop_set_room_playback_permissions', { roomId, memberPlaybackEnabled }));
  if (result.memberPlaybackEnabled !== memberPlaybackEnabled || !result.canManage) throw new Error('The room service returned an unexpected response.');
  return result;
}
