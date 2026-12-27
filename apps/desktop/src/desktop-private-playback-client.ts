import { invoke } from '@tauri-apps/api/core';
import { readSafeSharedWebVtt, readSharedSubtitleTracksResponse } from '../../../packages/contracts/subtitles';

export type DesktopPrivatePlaybackAccess = { capability: string; url: string };

export async function openDesktopPrivatePlayback(assetId: string, accountId: string): Promise<DesktopPrivatePlaybackAccess> {
  const result: unknown = await invoke('desktop_open_private_playback', { assetId, expectedAccountId: accountId });
  return readDesktopPrivatePlaybackAccess(result);
}

export async function openDesktopRoomMediaPlayback(roomId: string, assetId: string, accountId: string): Promise<DesktopPrivatePlaybackAccess> {
  const result: unknown = await invoke('desktop_open_room_media_playback', { roomId, assetId, expectedAccountId: accountId });
  return readDesktopPrivatePlaybackAccess(result);
}

function readDesktopPrivatePlaybackAccess(result: unknown): DesktopPrivatePlaybackAccess {
  if (typeof result !== 'object' || result === null || !('capability' in result) || !('url' in result) ||
    typeof result.capability !== 'string' || !/^[a-f0-9]{64}$/u.test(result.capability) || typeof result.url !== 'string') {
    throw new Error('Private playback returned invalid access information.');
  }
  const validUrls = [
    'watch-private://localhost/' + result.capability,
    'http://watch-private.localhost/' + result.capability,
  ];
  if (!validUrls.includes(result.url)) throw new Error('Private playback returned an invalid URL.');
  return { capability: result.capability, url: result.url };
}

export async function closeDesktopPrivatePlayback(capability: string) {
  await invoke('desktop_close_private_playback', { capability });
}

export async function loadDesktopPrivateSubtitles(capability: string) {
  const result: unknown = await invoke('desktop_private_subtitle_list', { capability });
  return readSharedSubtitleTracksResponse(result)?.items ?? null;
}

export async function loadDesktopPrivateSubtitleContent(capability: string, subtitleId: string) {
  const result: unknown = await invoke('desktop_private_subtitle_content', { capability, subtitleId });
  return readSafeSharedWebVtt(result);
}
