import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { isYouTubeVideoId, type YouTubeEmbedEligibility } from '../../../../packages/contracts/youtube-playback.js';

const API_URL = 'https://youtube.googleapis.com/youtube/v3/videos';
const REQUEST_TIMEOUT_MS = 5_000;
const MAX_JSON_BYTES = 32 * 1024;
const USER_WINDOW_MS = 60 * 60 * 1_000;
const MAX_USER_CHECKS_PER_HOUR = 60;
const MAX_PROCESS_CHECKS_PER_QUOTA_DAY = 4_000;
const MAX_TRACKED_USERS = 5_000;
const PROVIDER_UNAVAILABLE: YouTubeEmbedEligibility = { status: 'unavailable', reason: 'provider-error' };

type JsonObject = Record<string, unknown>;

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function quotaDay(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

@Injectable()
export class YouTubePlaybackEligibilityService {
  private readonly userChecks = new Map<string, number[]>();
  private currentQuotaDay = '';
  private processChecksToday = 0;
  private lastUserCleanupAt = 0;

  async check(videoId: string, userId: string): Promise<YouTubeEmbedEligibility> {
    if (!isYouTubeVideoId(videoId)) return { status: 'blocked', reason: 'video-unavailable' };
    const apiKey = this.apiKey();
    if (!apiKey) return { status: 'unavailable', reason: 'not-configured' };
    this.consumeQuota(userId);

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
      if (!response.ok) return PROVIDER_UNAVAILABLE;

      const declaredLength = response.headers.get('content-length');
      if (declaredLength && Number(declaredLength) > MAX_JSON_BYTES) return PROVIDER_UNAVAILABLE;
      const payload = await readBoundedJson(response);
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

  private consumeQuota(userId: string): void {
    const now = Date.now();
    const today = quotaDay(new Date(now));
    if (today !== this.currentQuotaDay) {
      this.currentQuotaDay = today;
      this.processChecksToday = 0;
    }
    if (this.processChecksToday >= MAX_PROCESS_CHECKS_PER_QUOTA_DAY) {
      throw new HttpException('YouTube embed checks have reached the daily service limit.', HttpStatus.TOO_MANY_REQUESTS);
    }

    if (now - this.lastUserCleanupAt >= USER_WINDOW_MS) {
      this.lastUserCleanupAt = now;
      for (const [accountId, checks] of this.userChecks) {
        if (checks.every((at) => now - at >= USER_WINDOW_MS)) this.userChecks.delete(accountId);
      }
    }
    if (!this.userChecks.has(userId) && this.userChecks.size >= MAX_TRACKED_USERS) {
      throw new HttpException('Too many accounts are checking YouTube videos right now. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }

    const activeChecks = (this.userChecks.get(userId) ?? []).filter((at) => now - at < USER_WINDOW_MS);
    if (activeChecks.length >= MAX_USER_CHECKS_PER_HOUR) {
      throw new HttpException('Too many YouTube embed checks. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
    activeChecks.push(now);
    this.userChecks.set(userId, activeChecks);
    this.processChecksToday += 1;
  }

  private apiKey(): string | null {
    const key = process.env.YOUTUBE_DATA_API_KEY?.trim();
    return key && key.length <= 256 && !/[\r\n]/.test(key) ? key : null;
  }
}

async function readBoundedJson(response: Response): Promise<JsonObject | null> {
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_JSON_BYTES) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    const parsed: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    return isJsonObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
