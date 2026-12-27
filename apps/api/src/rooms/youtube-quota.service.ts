import { HttpException, HttpStatus, Injectable, ServiceUnavailableException, type OnModuleDestroy } from '@nestjs/common';
import { LocalYouTubeQuota } from './youtube-quota-local.js';
import { RedisYouTubeQuota } from './youtube-quota-redis.js';
import type { YouTubeQuotaFeature } from './youtube-quota.js';

const LIMIT_MESSAGES: Record<YouTubeQuotaFeature, string> = {
  search: 'YouTube search has reached its request limit. Try again later.',
  playlist: 'YouTube playlist browsing has reached its request limit. Try again later.',
  eligibility: 'YouTube embed checks have reached their request limit. Try again later.',
};

@Injectable()
export class YouTubeQuotaService implements OnModuleDestroy {
  private readonly local = new LocalYouTubeQuota();
  private readonly shared: RedisYouTubeQuota | undefined;

  constructor() {
    const url = process.env.REDIS_URL?.trim();
    this.shared = url ? new RedisYouTubeQuota(url) : undefined;
  }

  async consume(feature: YouTubeQuotaFeature, userId: string): Promise<void> {
    let allowed: boolean;
    try {
      allowed = this.shared ? await this.shared.consume(feature, userId) : this.local.consume(feature, userId);
    } catch {
      throw new ServiceUnavailableException('YouTube request limits are temporarily unavailable.');
    }
    if (!allowed) throw new HttpException(LIMIT_MESSAGES[feature], HttpStatus.TOO_MANY_REQUESTS);
  }

  async onModuleDestroy() { await this.shared?.close(); }
}
