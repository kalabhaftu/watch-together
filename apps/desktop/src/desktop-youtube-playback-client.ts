import { invoke } from '@tauri-apps/api/core';
import { isYouTubeVideoId, readYouTubeEmbedEligibility, type YouTubeEmbedEligibility } from '../../../packages/contracts/youtube-playback';

function readableError(error: unknown): string {
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'The YouTube eligibility service could not be reached.';
}

export async function checkDesktopYouTubePlaybackEligibility(
  roomId: string,
  videoId: string,
): Promise<YouTubeEmbedEligibility> {
  if (!isYouTubeVideoId(videoId)) throw new Error('YouTube video identifier is invalid.');

  let response: unknown;
  try {
    response = await invoke<unknown>('desktop_check_youtube_playback_eligibility', { roomId, videoId });
  } catch (error) {
    throw new Error(readableError(error));
  }

  const eligibility = readYouTubeEmbedEligibility(response);
  if (!eligibility) throw new Error('The YouTube eligibility service returned an unexpected response.');
  return eligibility;
}
