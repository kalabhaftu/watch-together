import { HttpException, HttpStatus, Injectable, ServiceUnavailableException, type OnModuleDestroy } from '@nestjs/common';
import { authLimitIdentity, RedisAuthRateLimits } from './auth-rate-limit-redis.js';

type Bucket = { count: number; resetsAt: number };

const MAX_TRACKED_BUCKETS = 8_192;

@Injectable()
export class AuthRateLimiter implements OnModuleDestroy {
  private readonly buckets = new Map<string, Bucket>();
  private readonly shared: RedisAuthRateLimits | undefined;
  private readinessProbe: Promise<boolean> | undefined;

  constructor() {
    const url = process.env.REDIS_URL?.trim();
    this.shared = url ? new RedisAuthRateLimits(url) : undefined;
  }

  async consumeShared(scope: string, address: string, limit: number, windowMs: number): Promise<void> {
    const identity = authLimitIdentity(scope, address);
    if (!this.shared) { this.consumeLocal(scope, identity, limit, windowMs); return; }
    let allowed: boolean;
    try {
      allowed = await this.shared.consume(scope, identity, limit, windowMs, MAX_TRACKED_BUCKETS);
    } catch {
      throw new ServiceUnavailableException('The service is temporarily unavailable.');
    }
    if (!allowed) throw new HttpException('Try again later.', HttpStatus.TOO_MANY_REQUESTS);
  }

  async resetShared(scope: string, address: string): Promise<void> {
    const identity = authLimitIdentity(scope, address);
    if (!this.shared) {
      this.buckets.delete(`${scope}:${identity}`);
      return;
    }
    try {
      await this.shared.reset(scope, identity);
    } catch {
      throw new ServiceUnavailableException('The service is temporarily unavailable.');
    }
  }

  isReady(): Promise<boolean> {
    if (!this.shared) return Promise.resolve(true);
    if (!this.readinessProbe) {
      this.readinessProbe = this.shared.isReady().finally(() => { this.readinessProbe = undefined; });
    }
    return this.readinessProbe;
  }

  onModuleDestroy() { this.shared?.close(); }

  private consumeLocal(scope: string, address: string, limit: number, windowMs: number): void {
    const now = Date.now();
    const key = `${scope}:${address}`;
    const existing = this.buckets.get(key);

    if (existing && existing.resetsAt > now) {
      if (existing.count >= limit) throw new HttpException('Try again later.', HttpStatus.TOO_MANY_REQUESTS);
      existing.count += 1;
      return;
    }

    if (existing) this.buckets.delete(key);
    if (this.buckets.size >= MAX_TRACKED_BUCKETS) this.removeExpired(now);
    if (this.buckets.size >= MAX_TRACKED_BUCKETS) {
      throw new HttpException('Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }

    this.buckets.set(key, { count: 1, resetsAt: now + windowMs });
  }

  private removeExpired(now: number): void {
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetsAt <= now) this.buckets.delete(key);
    }
  }
}
