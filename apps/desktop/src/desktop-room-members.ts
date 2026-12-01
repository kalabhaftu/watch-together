import { invoke } from '@tauri-apps/api/core';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function removeDesktopRoomMember(roomId: string, memberId: string): Promise<void> {
  if (!UUID_PATTERN.test(roomId)) throw new Error('Room identifier is invalid.');
  if (!UUID_PATTERN.test(memberId)) throw new Error('Member identifier is invalid.');

  const response = await invoke<unknown>('desktop_remove_room_member', { roomId, memberId });
  if (response !== null) throw new Error('The room service returned an unexpected response.');
}
