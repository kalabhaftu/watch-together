import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

const ATTEMPTS_PER_WINDOW = 10;
const WINDOW_MS = 15 * 60_000;
const MAX_TRACKED_KEYS = 8_192;

type AttemptWindow = { attempts: number; expiresAt: number };

/** This limiter is process-local; multi-instance deployments need a shared store. */
@Injectable()
export class RoomPasswordAttemptLimiter {
  private readonly windows = new Map<string, AttemptWindow>();
  private checksSincePrune = 0;

  begin(userId: string, roomId: string, now = Date.now(), maximum = ATTEMPTS_PER_WINDOW): void {
    const key = `${userId}:${roomId}`;
    let current = this.windows.get(key);
    if (current && current.expiresAt <= now) {
      this.windows.delete(key);
      current = undefined;
    }
    if (current && current.attempts >= maximum) {
      throw new HttpException(
        { code: 'ROOM_PASSWORD_RATE_LIMITED', message: 'Too many password attempts. Try again later.' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (!current) {
      this.pruneIfNeeded(now);
      if (this.windows.size >= MAX_TRACKED_KEYS) {
        throw new HttpException('Try again later.', HttpStatus.TOO_MANY_REQUESTS);
      }
      current = { attempts: 0, expiresAt: now + WINDOW_MS };
      this.windows.set(key, current);
    }

    current.attempts += 1;
    this.checksSincePrune += 1;
    this.pruneIfNeeded(now);
  }

  clear(userId: string, roomId: string): void {
    this.windows.delete(`${userId}:${roomId}`);
  }

  private pruneIfNeeded(now: number): void {
    if (this.checksSincePrune < 128 && this.windows.size < MAX_TRACKED_KEYS) return;
    this.checksSincePrune = 0;
    for (const [key, window] of this.windows) {
      if (window.expiresAt <= now) this.windows.delete(key);
    }
  }
}
