import { invoke } from '@tauri-apps/api/core';
import { isYouTubeVideoId } from '../../../packages/contracts/youtube-playback';

export type DesktopYouTubeExternalDestination = 'video' | 'youtube-terms' | 'google-privacy';

export async function openDesktopYouTubeExternal(
  destination: DesktopYouTubeExternalDestination,
  videoId?: string,
): Promise<void> {
  const sourceUrl = destination === 'video'
    ? isYouTubeVideoId(videoId) ? `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}` : null
    : destination === 'youtube-terms'
      ? 'https://www.youtube.com/t/terms'
      : 'https://policies.google.com/privacy';
  if (!sourceUrl) throw new Error('The YouTube link is invalid.');

  try {
    await invoke<void>('desktop_open_personal_watchlist_url', { sourceUrl });
  } catch {
    throw new Error('The default browser could not open that link.');
  }
}
