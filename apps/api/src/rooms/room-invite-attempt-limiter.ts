import { Injectable } from '@nestjs/common';
import { AuthRateLimiter } from '../auth/rate-limiter.js';

@Injectable()
export class RoomInviteAttemptLimiter {
  constructor(private readonly limits: AuthRateLimiter) {}

  async check(token: string, identity: string) {
    if (token.length !== 12) return;
    await this.limits.consumeShared('room-short-invite-client', identity, 30, 15 * 60_000);
    await this.limits.consumeShared('room-short-invite-global', 'all', 5_000, 60_000);
  }
}
