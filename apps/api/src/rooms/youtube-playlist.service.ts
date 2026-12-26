import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { isYouTubePlaylistId, isYouTubePlaylistPageToken, YOUTUBE_PLAYLIST_PAGE_SIZE, type YouTubePlaylistPage } from '../../../../packages/contracts/youtube-playlist.js';
import { isYouTubeVideoId } from '../../../../packages/contracts/youtube-playback.js';

const API_URL = 'https://youtube.googleapis.com/youtube/v3/playlistItems';
const MAX_BYTES = 64 * 1024;
const WINDOW_MS = 60 * 60 * 1000;
const MAX_USER_REQUESTS = 30;
const MAX_TRACKED_USERS = 5000;
const MAX_DAILY_REQUESTS = 1000;
const UNAVAILABLE: YouTubePlaylistPage = { status: 'unavailable', reason: 'provider-error' };

@Injectable()
export class YouTubePlaylistService {
  private readonly requests = new Map<string, number[]>();
  private day = '';
  private dailyRequests = 0;
  private lastCleanup = 0;

  async browse(playlistId: string, pageToken: string | undefined, userId: string): Promise<YouTubePlaylistPage> {
    if (!isYouTubePlaylistId(playlistId) || (pageToken !== undefined && !isYouTubePlaylistPageToken(pageToken))) return UNAVAILABLE;
    const key = process.env.YOUTUBE_DATA_API_KEY?.trim();
    if (!key || key.length > 256 || /[\r\n]/.test(key)) return { status: 'unavailable', reason: 'not-configured' };
    this.consumeQuota(userId);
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
      if (response.status === 404) return { status: 'unavailable', reason: 'not-found' };
      if (!response.ok || Number(response.headers.get('content-length') ?? 0) > MAX_BYTES) return UNAVAILABLE;
      const payload = await readBoundedJson(response);
      if (!payload || !Array.isArray(payload.items) || payload.items.length > YOUTUBE_PLAYLIST_PAGE_SIZE ||
        !(payload.nextPageToken === undefined || isYouTubePlaylistPageToken(payload.nextPageToken))) return UNAVAILABLE;
      const items: Array<{ videoId: string; title: string }> = [];
      const seen = new Set<string>();
      for (const item of payload.items) {
        if (!isObject(item) || !isObject(item.snippet) || !isObject(item.snippet.resourceId)) continue;
        const { title, resourceId } = item.snippet;
        if (resourceId.kind !== 'youtube#video' || !isYouTubeVideoId(resourceId.videoId) || seen.has(resourceId.videoId) || typeof title !== 'string' ||
          title === 'Private video' || title === 'Deleted video') continue;
        const cleaned = Array.from(title.replace(/[\u0000-\u001f\u007f]/gu, ' ').trim()).slice(0, 120).join('');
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

  private consumeQuota(userId: string): void {
    const now = Date.now();
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
    if (day !== this.day) { this.day = day; this.dailyRequests = 0; }
    if (now - this.lastCleanup >= WINDOW_MS) {
      this.lastCleanup = now;
      for (const [id, times] of this.requests) if (times.every((time) => now - time >= WINDOW_MS)) this.requests.delete(id);
    }
    const times = (this.requests.get(userId) ?? []).filter((time) => now - time < WINDOW_MS);
    if (this.dailyRequests >= MAX_DAILY_REQUESTS || times.length >= MAX_USER_REQUESTS ||
      (!this.requests.has(userId) && this.requests.size >= MAX_TRACKED_USERS)) {
      throw new HttpException('YouTube playlist browsing has reached its request limit. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
    times.push(now);
    this.requests.set(userId, times);
    this.dailyRequests++;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function readBoundedJson(response: Response): Promise<Record<string, unknown> | null> {
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_BYTES) { await reader.cancel().catch(() => undefined); return null; }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  return isObject(value) ? value : null;
}
