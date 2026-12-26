import { invoke } from '@tauri-apps/api/core';
import { readGuestRoom, readGuestRoomId } from '../../../packages/contracts/room-guest';
import { isYouTubeVideoId, readYouTubeEmbedEligibility } from '../../../packages/contracts/youtube-playback';
import type { DesktopUser, RoomSummary } from './desktop-contracts';
import { readDesktopRoomSummaryResponse } from './desktop-room-summary-contract';
import { readDesktopRoomInviteToken } from './desktop-room-invite-join';
import { isValidDesktopRoomPassword } from './desktop-room-password-contract';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readUser(value: unknown): DesktopUser | null {
  if (!record(value) || !record(value.user)) return null;
  const user = value.user;
  if (typeof user.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(user.id)
    || typeof user.email !== 'string' || user.email.length > 320 || typeof user.isGuest !== 'boolean'
    || !(user.emailVerifiedAt === null || (typeof user.emailVerifiedAt === 'string' && Number.isFinite(Date.parse(user.emailVerifiedAt))))
    || !record(user.profile) || typeof user.profile.username !== 'string' || typeof user.profile.displayName !== 'string'
    || !(user.profile.bio === null || typeof user.profile.bio === 'string')) return null;
  return { id: user.id, email: user.email, isGuest: user.isGuest, emailVerifiedAt: user.emailVerifiedAt,
    profile: { username: user.profile.username, displayName: user.profile.displayName, bio: user.profile.bio } };
}

export async function startDesktopGuest(): Promise<DesktopUser> {
  const user = readUser(await invoke<unknown>('desktop_start_guest'));
  if (!user?.isGuest) throw new Error('The guest account service returned an unexpected response.');
  return user;
}

export async function signInForDesktopGuestInvite(email: string, password: string): Promise<DesktopUser> {
  const user = readUser(await invoke<unknown>('desktop_login', { email, password }));
  if (!user || user.isGuest) throw new Error('The account service returned an unexpected response. Refresh your account before retrying.');
  return user;
}

export async function upgradeDesktopGuest(email: string, password: string): Promise<{ user: DesktopUser; message: string; verificationUrl: string | null }> {
  const result = await invoke<unknown>('desktop_upgrade_guest', { email, password });
  const user = readUser(result);
  if (!user || user.isGuest || !record(result) || typeof result.message !== 'string' || result.message.length > 500) {
    throw new Error('The account service returned an unexpected response. Refresh your account before retrying.');
  }
  const verificationUrl = typeof result.verificationUrl === 'string' && result.verificationUrl.length <= 2048
    ? result.verificationUrl : null;
  return { user, message: result.message, verificationUrl };
}

export async function clearDesktopGuest(accountId: string): Promise<void> {
  await invoke<void>('desktop_clear_guest', { accountId });
}

export async function refreshDesktopGuestAccount(): Promise<DesktopUser> {
  const user = readUser(await invoke<unknown>('desktop_me'));
  if (!user) throw new Error('Your account session has expired. Sign in again.');
  return user;
}

export async function resendDesktopGuestVerification(email: string): Promise<{ message: string; verificationUrl: string | null }> {
  const result = await invoke<unknown>('desktop_resend_guest_verification', { email });
  if (!record(result) || typeof result.message !== 'string' || result.message.length > 500) {
    throw new Error('The account service returned an unexpected response.');
  }
  return { message: result.message, verificationUrl: typeof result.verificationUrl === 'string' && result.verificationUrl.length <= 2048 ? result.verificationUrl : null };
}

export async function joinDesktopGuestInvite(value: string, password?: string): Promise<string> {
  const token = readDesktopRoomInviteToken(value);
  if (!token || (password !== undefined && !isValidDesktopRoomPassword(password))) throw new Error('Enter a valid invitation and room password if required.');
  const roomId = readGuestRoomId(await invoke<unknown>('desktop_join_guest_invite', { token, password: password ?? null }));
  if (!roomId) throw new Error('The invitation service returned an unexpected response.');
  return roomId;
}

export async function getDesktopGuestRoom(roomId: string) {
  const room = readGuestRoom(await invoke<unknown>('desktop_get_guest_room', { roomId }), roomId);
  if (!room) throw new Error('The guest room service returned an unexpected response.');
  return room;
}

export async function checkDesktopGuestYouTube(roomId: string, videoId: string) {
  if (!isYouTubeVideoId(videoId)) throw new Error('Invalid YouTube video.');
  const result = readYouTubeEmbedEligibility(await invoke<unknown>('desktop_check_guest_youtube', { roomId, videoId }));
  if (!result) throw new Error('The YouTube eligibility service returned an unexpected response.');
  return result;
}

export async function promoteDesktopGuestRoom(roomId: string): Promise<RoomSummary> {
  const room = readDesktopRoomSummaryResponse(await invoke<unknown>('desktop_promote_guest_room', { roomId }));
  if (!room || room.id !== roomId) throw new Error('The room service returned an unexpected response.');
  return room;
}
