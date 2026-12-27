import { discardYouTubeResponse, readYouTubeResponse } from './youtube-response.js';
import { Injectable } from '@nestjs/common';
import { YouTubeQuotaService } from './youtube-quota.service.js';
import { isYouTubeVideoId, type YouTubeEmbedEligibility } from '../../../../packages/contracts/youtube-playback.js';

const API_URL = 'https://youtube.googleapis.com/youtube/v3/videos';
const REQUEST_TIMEOUT_MS = 5_000;
const MAX_JSON_BYTES = 32 * 1024;
const PROVIDER_UNAVAILABLE: YouTubeEmbedEligibility = { status: 'unavailable', reason: 'provider-error' };

type JsonObject = Record<string, unknown>;

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

@Injectable()
export class YouTubePlaybackEligibilityService {
  constructor(private readonly quota: YouTubeQuotaService) {}

  async check(videoId: string, userId: string): Promise<YouTubeEmbedEligibility> {
    if (!isYouTubeVideoId(videoId)) return { status: 'blocked', reason: 'video-unavailable' };
    const apiKey = this.apiKey();
    if (!apiKey) return { status: 'unavailable', reason: 'not-configured' };
    await this.quota.consume('eligibility', userId);

    const url = new URL(API_URL);
    url.searchParams.set('part', 'status');
    url.searchParams.set('id', videoId);
    url.searchParams.set('key', apiKey);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: { accept: 'application/json' },
        cache: 'no-store',
        redirect: 'error',
        signal: controller.signal,
      });
      if (!response.ok) {
        await discardYouTubeResponse(response);
        return PROVIDER_UNAVAILABLE;
      }

      const payload = await readYouTubeResponse(response, MAX_JSON_BYTES);
      if (!payload || !Array.isArray(payload.items)) return PROVIDER_UNAVAILABLE;
      const video = payload.items.find((item) => isJsonObject(item) && item.id === videoId);
      if (!isJsonObject(video) || !isJsonObject(video.status)) {
        return { status: 'blocked', reason: 'video-unavailable' };
      }

      if (video.status.madeForKids === true) return { status: 'blocked', reason: 'made-for-kids' };
      if (video.status.madeForKids !== false || typeof video.status.embeddable !== 'boolean') {
        return PROVIDER_UNAVAILABLE;
      }
      return video.status.embeddable
        ? { status: 'allowed' }
        : { status: 'blocked', reason: 'embedding-disabled' };
    } catch {
      return PROVIDER_UNAVAILABLE;
    } finally {
      clearTimeout(timeout);
    }
  }

  private apiKey(): string | null {
    const key = process.env.YOUTUBE_DATA_API_KEY?.trim();
    return key && key.length <= 256 && !/[\r\n]/.test(key) ? key : null;
  }
}
