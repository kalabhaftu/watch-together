import { isYouTubeVideoId } from './youtube-playback';

const PLAYLIST_ID = /^[A-Za-z0-9_-]{10,128}$/;
const PAGE_TOKEN = /^[A-Za-z0-9_+=/-]{1,512}$/;
export const YOUTUBE_PLAYLIST_PAGE_SIZE = 20;

export type YouTubePlaylistPage =
  | { status: 'available'; playlistId: string; items: Array<{ videoId: string; title: string }>; nextPageToken: string | null }
  | { status: 'unavailable'; reason: 'not-configured' | 'provider-error' | 'not-found' };

export function isYouTubePlaylistId(value: unknown): value is string {
  return typeof value === 'string' && PLAYLIST_ID.test(value);
}

export function isYouTubePlaylistPageToken(value: unknown): value is string {
  return typeof value === 'string' && PAGE_TOKEN.test(value);
}

export function youtubePlaylistIdFromUrl(value: unknown): string | null {
  if (isYouTubePlaylistId(value)) return value;
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(url.hostname.toLowerCase())) return null;
    const id = url.searchParams.get('list');
    return isYouTubePlaylistId(id) ? id : null;
  } catch {
    return null;
  }
}

export function readYouTubePlaylistPage(value: unknown, playlistId: string): YouTubePlaylistPage | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || !isYouTubePlaylistId(playlistId)) return null;
  const page = value as Record<string, unknown>;
  if (page.status === 'unavailable' && (page.reason === 'not-configured' || page.reason === 'provider-error' || page.reason === 'not-found')) {
    return { status: 'unavailable', reason: page.reason };
  }
  if (page.status !== 'available' || page.playlistId !== playlistId || !Array.isArray(page.items) ||
    page.items.length > YOUTUBE_PLAYLIST_PAGE_SIZE ||
    !(page.nextPageToken === null || isYouTubePlaylistPageToken(page.nextPageToken))) return null;
  const items: Array<{ videoId: string; title: string }> = [];
  for (const item of page.items) {
    if (typeof item !== 'object' || item === null || Array.isArray(item) || !isYouTubeVideoId(item.videoId) ||
      typeof item.title !== 'string' || !item.title.trim() || Array.from(item.title).length > 120 ||
      new TextEncoder().encode(item.title).byteLength > 480 || /[\u0000-\u001f\u007f]/u.test(item.title)) return null;
    items.push({ videoId: item.videoId, title: item.title.trim() });
  }
  return { status: 'available', playlistId, items, nextPageToken: page.nextPageToken };
}
