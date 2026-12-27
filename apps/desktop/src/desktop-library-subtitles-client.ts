import { invoke } from '@tauri-apps/api/core';
import { readMediaActionResponse } from '../../../packages/contracts/media-library';
import {
  readSharedSubtitleInput, readSharedSubtitleTrackResponse, readSharedSubtitleTracksResponse,
  type SharedSubtitleInput,
} from '../../../packages/contracts/subtitles';

export async function listDesktopLibrarySubtitles(assetId: string, accountId: string) {
  const result: unknown = await invoke('desktop_list_library_subtitles', { assetId, expectedAccountId: accountId });
  const tracks = readSharedSubtitleTracksResponse(result);
  if (!tracks) throw new Error('The saved subtitle list was invalid.');
  return tracks.items;
}

export async function addDesktopLibrarySubtitle(assetId: string, accountId: string, input: SharedSubtitleInput) {
  const safeInput = readSharedSubtitleInput(input);
  if (!safeInput) throw new Error('Use a valid language, label and plain-text WebVTT track up to 512 KiB.');
  const result: unknown = await invoke('desktop_add_library_subtitle', { assetId, expectedAccountId: accountId, input: safeInput });
  const track = readSharedSubtitleTrackResponse(result);
  if (!track) throw new Error('The saved subtitle response was invalid.');
  return track.item;
}

export async function deleteDesktopLibrarySubtitle(assetId: string, accountId: string, subtitleId: string) {
  const result: unknown = await invoke('desktop_delete_library_subtitle', { assetId, expectedAccountId: accountId, subtitleId });
  if (!readMediaActionResponse(result, 'deleted')) throw new Error('The subtitle removal response was invalid.');
}
