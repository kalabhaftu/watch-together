import { invoke } from '@tauri-apps/api/core';
import { readMediaActionResponse } from '../../../packages/contracts/media-library';
import {
  readSafeSharedWebVtt, readSharedSubtitleInput, readSharedSubtitleTrackResponse,
  readSharedSubtitleTracksResponse, type SharedSubtitleInput,
} from '../../../packages/contracts/subtitles';

export async function listDesktopQueueSubtitles(roomId: string, itemId: string, accountId: string) {
  const result: unknown = await invoke('desktop_list_queue_subtitles', { roomId, itemId, expectedAccountId: accountId });
  const tracks = readSharedSubtitleTracksResponse(result);
  if (!tracks) throw new Error('The saved subtitle list was invalid.');
  return tracks.items;
}

export async function addDesktopQueueSubtitle(roomId: string, itemId: string, accountId: string, input: SharedSubtitleInput) {
  const safeInput = readSharedSubtitleInput(input);
  if (!safeInput) throw new Error('Use a valid language, label and plain-text WebVTT track up to 512 KiB.');
  const result: unknown = await invoke('desktop_add_queue_subtitle', { roomId, itemId, expectedAccountId: accountId, input: safeInput });
  const track = readSharedSubtitleTrackResponse(result);
  if (!track) throw new Error('The saved subtitle response was invalid.');
  return track.item;
}

export async function deleteDesktopQueueSubtitle(roomId: string, itemId: string, accountId: string, subtitleId: string) {
  const result: unknown = await invoke('desktop_delete_queue_subtitle', { roomId, itemId, expectedAccountId: accountId, subtitleId });
  if (!readMediaActionResponse(result, 'deleted')) throw new Error('The subtitle removal response was invalid.');
}

export async function loadDesktopQueueSubtitleContent(roomId: string, itemId: string, accountId: string, subtitleId: string) {
  const result: unknown = await invoke('desktop_queue_subtitle_content', { roomId, itemId, expectedAccountId: accountId, subtitleId });
  const content = readSafeSharedWebVtt(result);
  if (!content) throw new Error('The saved subtitle content was invalid.');
  return content;
}
