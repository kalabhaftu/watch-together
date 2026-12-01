import { invoke } from '@tauri-apps/api/core';
import {
  isDesktopRoomInviteRevocationSuccess,
  readActiveDesktopRoomInvites,
  type ActiveDesktopRoomInvite,
} from './desktop-room-invite-management-contract';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function loadDesktopActiveRoomInvites(roomId: string): Promise<ActiveDesktopRoomInvite[]> {
  if (!UUID_PATTERN.test(roomId)) throw new Error('Room identifier is invalid.');
  const response = await invoke<unknown>('desktop_list_active_room_invites', { roomId });
  const invites = readActiveDesktopRoomInvites(response);
  if (!invites) throw new Error('The room service returned unexpected invitation-link metadata.');
  return invites;
}

export async function revokeDesktopRoomInvite(roomId: string, inviteId: string): Promise<void> {
  if (!UUID_PATTERN.test(roomId) || !UUID_PATTERN.test(inviteId)) {
    throw new Error('Invitation identifiers are invalid.');
  }
  const response = await invoke<unknown>('desktop_revoke_room_invite', { roomId, inviteId });
  if (!isDesktopRoomInviteRevocationSuccess(response)) {
    throw new Error('The room service returned an unexpected revocation response.');
  }
}
