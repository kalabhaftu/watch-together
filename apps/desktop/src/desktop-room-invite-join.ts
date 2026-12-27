import { invoke } from '@tauri-apps/api/core';
import type { RoomSummary } from './desktop-contracts';
import { readDesktopRoomSummaryResponse } from './desktop-room-summary-contract';
import { isValidDesktopRoomPassword } from './desktop-room-password-contract';
import { isRoomInviteToken } from '../../../packages/contracts/room-invite-token';

export function readDesktopRoomInviteToken(value: string): string | null {
  const trimmed = value.trim();
  if (isRoomInviteToken(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    const fragment = new URLSearchParams(url.hash.replace(/^#/, ''));
    const query = new URLSearchParams(url.search);
    const token = fragment.get('invite') ?? fragment.get('token') ?? url.hash.slice(1);
    if (isRoomInviteToken(token)) return token;
    const pathToken = url.pathname.match(/\/(?:join\/)?([A-Za-z0-9_-]+)\/?$/)?.[1];
    const queryToken = query.get('invite') ?? query.get('token');
    return isRoomInviteToken(pathToken) ? pathToken : isRoomInviteToken(queryToken) ? queryToken : null;
  } catch {
    return null;
  }
}

export async function joinDesktopRoomInvite(token: string, password?: string): Promise<RoomSummary> {
  if (!isRoomInviteToken(token)) throw new Error('Enter a valid room invitation token or link.');
  if (password !== undefined && !isValidDesktopRoomPassword(password)) {
    throw new Error('Room passwords must contain 8 to 128 characters.');
  }
  const result = await invoke<unknown>('desktop_join_invite', { token, password: password ?? null });
  const room = readDesktopRoomSummaryResponse(result);
  if (!room) throw new Error('The room service returned an unexpected response.');
  return room;
}
