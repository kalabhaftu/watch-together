import { isExternalQueueSourceTitle } from './external-queue-source';
import { isYouTubeVideoId } from './youtube-playback';

export const MAX_YOUTUBE_SEARCH_RESULTS = 15;

export type YouTubeSearchResponse =
  | { status: 'available'; items: Array<{ videoId: string; title: string; channelTitle?: string }> }
  | { status: 'unavailable'; reason: 'not-configured' | 'provider-error' };

export function readYouTubeSearchQuery(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 400 || /[\u0000-\u001f\u007f]/u.test(value)) return null;
  const query = value.trim();
  const length = Array.from(query).length;
  if (length < 2 || length > 100 || new TextEncoder().encode(query).byteLength > 400) return null;
  return query;
}

export function readYouTubeSearchResponse(value: unknown): YouTubeSearchResponse | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const response = value as Record<string, unknown>;
  if (response.status === 'unavailable' &&
    (response.reason === 'not-configured' || response.reason === 'provider-error')) {
    return { status: 'unavailable', reason: response.reason };
  }
  if (response.status !== 'available' || !Array.isArray(response.items) ||
    response.items.length > MAX_YOUTUBE_SEARCH_RESULTS) return null;
  const items: Array<{ videoId: string; title: string; channelTitle?: string }> = [];
  const seen = new Set<string>();
  for (const item of response.items) {
    if (typeof item !== 'object' || item === null || Array.isArray(item) ||
      !isYouTubeVideoId(item.videoId) || !isExternalQueueSourceTitle(item.title) || seen.has(item.videoId)) return null;
    if (item.channelTitle !== undefined && (typeof item.channelTitle !== 'string' ||
      item.channelTitle.length < 1 || item.channelTitle.length > 120 || /[\u0000-\u001f\u007f]/u.test(item.channelTitle))) return null;
    seen.add(item.videoId);
    items.push({ videoId: item.videoId, title: item.title.trim(),
      ...(typeof item.channelTitle === 'string' ? { channelTitle: item.channelTitle } : {}) });
  }
  return { status: 'available', items };
}
