import { invoke } from '@tauri-apps/api/core';
import { readRoomPresence } from '../../../packages/contracts/room-presence';

export async function loadDesktopRoomPresence(roomId: string, clientId: string) {
  const response: unknown = await invoke('desktop_room_presence', { roomId, clientId, leave: false });
  const members = readRoomPresence(response);
  if (!members) throw new Error('The room presence response was invalid.');
  return members;
}

export async function leaveDesktopRoomPresence(roomId: string, clientId: string) {
  await invoke('desktop_room_presence', { roomId, clientId, leave: true });
}
