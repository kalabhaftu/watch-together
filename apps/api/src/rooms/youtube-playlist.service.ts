import { decodeYouTubeSnippetText } from './youtube-snippet-text.js';
import { discardYouTubeResponse, readYouTubeResponse } from './youtube-response.js';
import { Injectable } from '@nestjs/common';
import { YouTubeQuotaService } from './youtube-quota.service.js';
import { isYouTubePlaylistId, isYouTubePlaylistPageToken, YOUTUBE_PLAYLIST_PAGE_SIZE, type YouTubePlaylistPage } from '../../../../packages/contracts/youtube-playlist.js';
import { isYouTubeVideoId } from '../../../../packages/contracts/youtube-playback.js';

const API_URL = 'https://youtube.googleapis.com/youtube/v3/playlistItems';
const MAX_BYTES = 64 * 1024;
const UNAVAILABLE: YouTubePlaylistPage = { status: 'unavailable', reason: 'provider-error' };

@Injectable()
export class YouTubePlaylistService {
  constructor(private readonly quota: YouTubeQuotaService) {}

  async browse(playlistId: string, pageToken: string | undefined, userId: string): Promise<YouTubePlaylistPage> {
    if (!isYouTubePlaylistId(playlistId) || (pageToken !== undefined && !isYouTubePlaylistPageToken(pageToken))) return UNAVAILABLE;
    const key = process.env.YOUTUBE_DATA_API_KEY?.trim();
    if (!key || key.length > 256 || /[\r\n]/.test(key)) return { status: 'unavailable', reason: 'not-configured' };
    await this.quota.consume('playlist', userId);
    const url = new URL(API_URL);
    url.searchParams.set('part', 'snippet');
    url.searchParams.set('fields', 'nextPageToken,items(snippet(title,resourceId(kind,videoId)))');
    url.searchParams.set('playlistId', playlistId);
    url.searchParams.set('maxResults', String(YOUTUBE_PLAYLIST_PAGE_SIZE));
    url.searchParams.set('key', key);
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(url, { headers: { accept: 'application/json' }, cache: 'no-store', redirect: 'error', signal: controller.signal });
      if (response.status === 404) {
        await discardYouTubeResponse(response);
        return { status: 'unavailable', reason: 'not-found' };
      }
      if (!response.ok) {
        await discardYouTubeResponse(response);
        return UNAVAILABLE;
      }
      const payload = await readYouTubeResponse(response, MAX_BYTES);
      if (!payload || !Array.isArray(payload.items) || payload.items.length > YOUTUBE_PLAYLIST_PAGE_SIZE ||
        !(payload.nextPageToken === undefined || isYouTubePlaylistPageToken(payload.nextPageToken))) return UNAVAILABLE;
      const items: Array<{ videoId: string; title: string }> = [];
      const seen = new Set<string>();
      for (const item of payload.items) {
        if (!isObject(item) || !isObject(item.snippet) || !isObject(item.snippet.resourceId)) continue;
        const { title, resourceId } = item.snippet;
        if (resourceId.kind !== 'youtube#video' || !isYouTubeVideoId(resourceId.videoId) || seen.has(resourceId.videoId) || typeof title !== 'string' ||
          title === 'Private video' || title === 'Deleted video') continue;
        const cleaned = Array.from(decodeYouTubeSnippetText(title).replace(/[\u0000-\u001f\u007f]/gu, ' ').trim()).slice(0, 120).join('');
        if (cleaned && new TextEncoder().encode(cleaned).byteLength <= 480) {
          seen.add(resourceId.videoId);
          items.push({ videoId: resourceId.videoId, title: cleaned });
        }
      }
      return { status: 'available', playlistId, items, nextPageToken: payload.nextPageToken as string | undefined ?? null };
    } catch {
      return UNAVAILABLE;
    } finally {
      clearTimeout(timeout);
    }
  }

}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
