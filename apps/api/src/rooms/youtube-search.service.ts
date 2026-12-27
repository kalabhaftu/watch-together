import { decodeYouTubeSnippetText } from './youtube-snippet-text.js';
import { discardYouTubeResponse, readYouTubeResponse } from './youtube-response.js';
import { Injectable } from '@nestjs/common';
import { YouTubeQuotaService } from './youtube-quota.service.js';
import { readEmbeddableSearchIds } from './youtube-search-eligibility.js';
import { readYouTubeVideoEligibility } from './youtube-video-eligibility.js';
import { isExternalQueueSourceTitle } from '../../../../packages/contracts/external-queue-source.js';
import { isYouTubeVideoId } from '../../../../packages/contracts/youtube-playback.js';
import {
  MAX_YOUTUBE_SEARCH_RESULTS,
  readYouTubeSearchQuery,
  type YouTubeSearchResponse,
} from '../../../../packages/contracts/youtube-search.js';

const API_URL = 'https://youtube.googleapis.com/youtube/v3/search';
const MAX_RESPONSE_BYTES = 64 * 1024;
const PROVIDER_UNAVAILABLE: YouTubeSearchResponse = { status: 'unavailable', reason: 'provider-error' };

@Injectable()
export class YouTubeSearchService {
  constructor(private readonly quota: YouTubeQuotaService) {}

  async search(rawQuery: string, userId: string): Promise<YouTubeSearchResponse> {
    const query = readYouTubeSearchQuery(rawQuery);
    if (!query) return PROVIDER_UNAVAILABLE;
    const key = process.env.YOUTUBE_DATA_API_KEY?.trim();
    if (!key || key.length > 256 || /[\r\n]/u.test(key)) return { status: 'unavailable', reason: 'not-configured' };
    await this.quota.consume('search', userId);

    const url = new URL(API_URL);
    url.searchParams.set('part', 'snippet');
    url.searchParams.set('type', 'video');
    url.searchParams.set('videoEmbeddable', 'true');
    url.searchParams.set('safeSearch', 'moderate');
    url.searchParams.set('maxResults', String(MAX_YOUTUBE_SEARCH_RESULTS));
    url.searchParams.set('fields', 'items(id(kind,videoId),snippet(title,channelTitle))');
    url.searchParams.set('q', query);
    url.searchParams.set('key', key);
    return this.request(url, false, key);
  }

  private feedCache: { expires: number; result: Promise<YouTubeSearchResponse> } | null = null;

  async feed(): Promise<YouTubeSearchResponse> {
    const key = process.env.YOUTUBE_DATA_API_KEY?.trim();
    if (!key || key.length > 256 || /[\r\n]/u.test(key)) return { status: 'unavailable', reason: 'not-configured' };
    if (this.feedCache && this.feedCache.expires > Date.now()) return this.feedCache.result;
    const url = new URL('https://youtube.googleapis.com/youtube/v3/videos');
    url.searchParams.set('part', 'snippet,status');
    url.searchParams.set('chart', 'mostPopular');
    url.searchParams.set('maxResults', String(MAX_YOUTUBE_SEARCH_RESULTS));
    url.searchParams.set('fields', 'items(id,snippet(title,channelTitle),status(embeddable,madeForKids))');
    url.searchParams.set('key', key);
    const result = this.request(url, true);
    this.feedCache = { expires: Date.now() + 10 * 60_000, result };
    return result;
  }

  private async request(url: URL, feed: boolean, searchKey?: string): Promise<YouTubeSearchResponse> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(url, {
        method: 'GET', headers: { accept: 'application/json' }, cache: 'no-store',
        redirect: 'error', signal: controller.signal,
      });
      if (!response.ok || Number(response.headers.get('content-length') ?? 0) > MAX_RESPONSE_BYTES) {
        await discardYouTubeResponse(response);
        return PROVIDER_UNAVAILABLE;
      }
      const payload = await readYouTubeResponse(response, MAX_RESPONSE_BYTES);
      if (!payload || !Array.isArray(payload.items) || payload.items.length > MAX_YOUTUBE_SEARCH_RESULTS) {
        return PROVIDER_UNAVAILABLE;
      }
      const items: Array<{ videoId: string; title: string; channelTitle?: string }> = [];
      const seen = new Set<string>();
      for (const item of payload.items) {
        if (!isObject(item) || !isObject(item.snippet)) continue;
        if (feed && readYouTubeVideoEligibility(item.status).status !== 'allowed') continue;
        const id = feed ? { kind: 'youtube#video', videoId: item.id } : item.id;
        if (!isObject(id)) continue;
        const { kind, videoId } = id;
        if (kind !== 'youtube#video' || !isYouTubeVideoId(videoId) || seen.has(videoId) ||
          typeof item.snippet.title !== 'string') continue;
        const title = Array.from(decodeYouTubeSnippetText(item.snippet.title).replace(/[\u0000-\u001f\u007f]/gu, ' ').trim()).slice(0, 120).join('');
        if (!isExternalQueueSourceTitle(title)) continue;
        seen.add(videoId);
        const channelTitle = typeof item.snippet.channelTitle === 'string'
          ? Array.from(decodeYouTubeSnippetText(item.snippet.channelTitle).replace(/[\u0000-\u001f\u007f]/gu, ' ').trim()).slice(0, 120).join('')
          : '';
        items.push({ videoId, title, ...(channelTitle ? { channelTitle } : {}) });
      }
      if (!feed && searchKey && items.length) {
        const allowed = await readEmbeddableSearchIds(items.map(item => item.videoId), searchKey);
        if (!allowed) return PROVIDER_UNAVAILABLE;
        return { status: 'available', items: items.filter(item => allowed.has(item.videoId)) };
      }
      return { status: 'available', items };
    } catch {
      return PROVIDER_UNAVAILABLE;
    } finally {
      clearTimeout(timeout);
    }
  }

}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
