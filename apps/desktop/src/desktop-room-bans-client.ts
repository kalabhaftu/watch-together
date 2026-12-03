import { invoke } from '@tauri-apps/api/core';
import {
  isRoomBanCursor,
  readRoomBanPage,
  type RoomBanPage,
} from '../../../packages/contracts/room-bans';

const PAGE_SIZE = 50;

function validateRoomBanIds(roomId: string, userId?: string): void {
  if (!isRoomBanCursor(roomId)) throw new Error('Room identifier is invalid.');
  if (userId !== undefined && !isRoomBanCursor(userId)) throw new Error('Account identifier is invalid.');
}

export async function loadDesktopRoomBans(roomId: string, cursor?: string | null): Promise<RoomBanPage> {
  validateRoomBanIds(roomId);
  if (cursor && !isRoomBanCursor(cursor)) throw new Error('Room ban cursor is invalid.');
  const response = await invoke<unknown>('desktop_list_room_bans', {
    roomId,
    limit: PAGE_SIZE,
    cursor: cursor ?? null,
  });
  const page = readRoomBanPage(response, PAGE_SIZE);
  if (!page || (cursor && page.nextCursor === cursor.toLowerCase())) {
    throw new Error('The room service returned an invalid ban list.');
  }
  return page;
}

async function sendDesktopRoomBanMutation(
  roomId: string,
  userId: string,
  command: 'desktop_ban_room_member' | 'desktop_unban_room_member',
): Promise<void> {
  validateRoomBanIds(roomId, userId);
  const response = await invoke<unknown>(command, { roomId, userId });
  if (response !== null) throw new Error('The room service returned an unexpected response.');
}

export function banDesktopRoomMember(roomId: string, userId: string): Promise<void> {
  return sendDesktopRoomBanMutation(roomId, userId, 'desktop_ban_room_member');
}

export function unbanDesktopRoomMember(roomId: string, userId: string): Promise<void> {
  return sendDesktopRoomBanMutation(roomId, userId, 'desktop_unban_room_member');
}
