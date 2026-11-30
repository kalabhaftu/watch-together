import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

type Bucket = { count: number; resetsAt: number };

const MAX_TRACKED_BUCKETS = 8_192;

/** Process-local protection for this single-process foundation. Production replicas need shared limits. */
@Injectable()
export class AuthRateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  consume(scope: string, address: string, limit: number, windowMs: number): void {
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
