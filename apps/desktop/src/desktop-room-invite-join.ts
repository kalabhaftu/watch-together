import { invoke } from '@tauri-apps/api/core';
import type { RoomSummary } from './desktop-contracts';
import { readDesktopRoomSummaryResponse } from './desktop-room-summary-contract';
import { isValidDesktopRoomPassword } from './desktop-room-password-contract';

const INVITE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function readDesktopRoomInviteToken(value: string): string | null {
  const trimmed = value.trim();
  if (INVITE_TOKEN_PATTERN.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    const fragment = new URLSearchParams(url.hash.replace(/^#/, ''));
    const query = new URLSearchParams(url.search);
    const token = fragment.get('invite') ?? fragment.get('token') ?? query.get('invite') ?? query.get('token');
    if (token && INVITE_TOKEN_PATTERN.test(token)) return token;
    return url.pathname.match(/\/(?:join\/)?([A-Za-z0-9_-]{43})\/?$/)?.[1] ?? null;
  } catch {
    return null;
  }
}

export async function joinDesktopRoomInvite(token: string, password?: string): Promise<RoomSummary> {
  if (!INVITE_TOKEN_PATTERN.test(token)) throw new Error('Enter a valid room invitation token or link.');
  if (password !== undefined && !isValidDesktopRoomPassword(password)) {
    throw new Error('Room passwords must contain 8 to 128 characters.');
  }
  const result = await invoke<unknown>('desktop_join_invite', { token, password: password ?? null });
  const room = readDesktopRoomSummaryResponse(result);
  if (!room) throw new Error('The room service returned an unexpected response.');
  return room;
}
