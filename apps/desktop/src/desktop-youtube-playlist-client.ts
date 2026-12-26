import { invoke } from '@tauri-apps/api/core';
import {
  isYouTubePlaylistId,
  isYouTubePlaylistPageToken,
  readYouTubePlaylistPage,
  type YouTubePlaylistPage,
} from '../../../packages/contracts/youtube-playlist';

export async function browseDesktopYouTubePlaylist(
  roomId: string, playlistId: string, pageToken?: string,
): Promise<YouTubePlaylistPage> {
  if (!isYouTubePlaylistId(playlistId) || (pageToken !== undefined && !isYouTubePlaylistPageToken(pageToken))) {
    throw new Error('The playlist or page token is invalid.');
  }
  const result = await invoke<unknown>('desktop_browse_youtube_playlist', { roomId, playlistId, pageToken: pageToken ?? null });
  const page = readYouTubePlaylistPage(result, playlistId);
  if (!page) throw new Error('The playlist service returned an unexpected response.');
  return page;
}
