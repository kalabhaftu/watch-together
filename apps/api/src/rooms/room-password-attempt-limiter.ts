import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { AuthRateLimiter } from '../auth/rate-limiter.js';

const ATTEMPTS_PER_WINDOW = 10;
const WINDOW_MS = 15 * 60_000;
const SCOPE = 'room-password-attempt';

@Injectable()
export class RoomPasswordAttemptLimiter {
  constructor(private readonly limits: AuthRateLimiter) {}

  async begin(userId: string, roomId: string, maximum = ATTEMPTS_PER_WINDOW): Promise<void> {
    try {
      await this.limits.consumeShared(SCOPE, JSON.stringify([userId, roomId]), maximum, WINDOW_MS);
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() === HttpStatus.TOO_MANY_REQUESTS) {
        throw new HttpException(
          { code: 'ROOM_PASSWORD_RATE_LIMITED', message: 'Too many password attempts. Try again later.' },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      throw error;
    }
  }

  async clear(userId: string, roomId: string): Promise<void> {
    await this.limits.resetShared(SCOPE, JSON.stringify([userId, roomId]));
  }
}
