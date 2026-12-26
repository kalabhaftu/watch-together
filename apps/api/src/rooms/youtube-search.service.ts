import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { isExternalQueueSourceTitle } from '../../../../packages/contracts/external-queue-source.js';
import { isYouTubeVideoId } from '../../../../packages/contracts/youtube-playback.js';
import {
  MAX_YOUTUBE_SEARCH_RESULTS,
  readYouTubeSearchQuery,
  type YouTubeSearchResponse,
} from '../../../../packages/contracts/youtube-search.js';

const API_URL = 'https://youtube.googleapis.com/youtube/v3/search';
const MAX_RESPONSE_BYTES = 64 * 1024;
const MAX_PROCESS_SEARCHES_PER_DAY = 40;
const MAX_USER_SEARCHES_PER_DAY = 5;
const MAX_TRACKED_USERS = 5000;
const PROVIDER_UNAVAILABLE: YouTubeSearchResponse = { status: 'unavailable', reason: 'provider-error' };
const quotaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
});

@Injectable()
export class YouTubeSearchService {
  private day = '';
  private searchesToday = 0;
  private readonly userSearches = new Map<string, number>();

  async search(rawQuery: string, userId: string): Promise<YouTubeSearchResponse> {
    const query = readYouTubeSearchQuery(rawQuery);
    if (!query) return PROVIDER_UNAVAILABLE;
    const key = process.env.YOUTUBE_DATA_API_KEY?.trim();
    if (!key || key.length > 256 || /[\r\n]/u.test(key)) return { status: 'unavailable', reason: 'not-configured' };
    this.consumeQuota(userId);

    const url = new URL(API_URL);
    url.searchParams.set('part', 'snippet');
    url.searchParams.set('type', 'video');
    url.searchParams.set('videoEmbeddable', 'true');
    url.searchParams.set('safeSearch', 'moderate');
    url.searchParams.set('maxResults', String(MAX_YOUTUBE_SEARCH_RESULTS));
    url.searchParams.set('fields', 'items(id(kind,videoId),snippet(title))');
    url.searchParams.set('q', query);
    url.searchParams.set('key', key);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(url, {
        method: 'GET', headers: { accept: 'application/json' }, cache: 'no-store',
        redirect: 'error', signal: controller.signal,
      });
      if (!response.ok || Number(response.headers.get('content-length') ?? 0) > MAX_RESPONSE_BYTES) {
        await response.body?.cancel().catch(() => undefined);
        return PROVIDER_UNAVAILABLE;
      }
      const payload = await readBoundedJson(response);
      if (!payload || !Array.isArray(payload.items) || payload.items.length > MAX_YOUTUBE_SEARCH_RESULTS) {
        return PROVIDER_UNAVAILABLE;
      }
      const items: Array<{ videoId: string; title: string }> = [];
      const seen = new Set<string>();
      for (const item of payload.items) {
        if (!isObject(item) || !isObject(item.id) || !isObject(item.snippet)) continue;
        const { kind, videoId } = item.id;
        if (kind !== 'youtube#video' || !isYouTubeVideoId(videoId) || seen.has(videoId) ||
          typeof item.snippet.title !== 'string') continue;
        const title = Array.from(item.snippet.title.replace(/[\u0000-\u001f\u007f]/gu, ' ').trim()).slice(0, 120).join('');
        if (!isExternalQueueSourceTitle(title)) continue;
        seen.add(videoId);
        items.push({ videoId, title });
      }
      return { status: 'available', items };
    } catch {
      return PROVIDER_UNAVAILABLE;
    } finally {
      clearTimeout(timeout);
    }
  }

  private consumeQuota(userId: string): void {
    const today = quotaDate.format(new Date());
    if (today !== this.day) {
      this.day = today;
      this.searchesToday = 0;
      this.userSearches.clear();
    }
    const userCount = this.userSearches.get(userId) ?? 0;
    if (this.searchesToday >= MAX_PROCESS_SEARCHES_PER_DAY || userCount >= MAX_USER_SEARCHES_PER_DAY ||
      (!this.userSearches.has(userId) && this.userSearches.size >= MAX_TRACKED_USERS)) {
      throw new HttpException('YouTube search has reached its request limit. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
    this.searchesToday += 1;
    this.userSearches.set(userId, userCount + 1);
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
      if (length > MAX_RESPONSE_BYTES) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  return isObject(value) ? value : null;
}
