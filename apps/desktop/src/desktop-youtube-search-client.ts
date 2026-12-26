import { invoke } from '@tauri-apps/api/core';
import { readYouTubeSearchQuery, readYouTubeSearchResponse, type YouTubeSearchResponse } from '../../../packages/contracts/youtube-search';

export async function searchDesktopYouTube(roomId: string, query: string): Promise<YouTubeSearchResponse> {
  const normalized = readYouTubeSearchQuery(query);
  if (!normalized) throw new Error('Enter 2 to 100 characters to search YouTube.');
  const result = await invoke<unknown>('desktop_search_youtube', { roomId, query: normalized });
  const response = readYouTubeSearchResponse(result);
  if (!response) throw new Error('The search service returned an unexpected response.');
  return response;
}
