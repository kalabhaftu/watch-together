import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { DatabaseService } from '../database/database.service.js';
import { profiles, sessions, users } from '../database/schema.js';
import { AUTH_SESSION_LIFETIME_MS } from './auth.constants.js';
import { getPublicUserWith } from './auth-user-query.js';
import { AuthService } from './auth.service.js';
import type { PublicUser } from './auth.types.js';
import { createOpaqueToken, hashOpaqueToken } from './crypto.js';
import { AuthRateLimiter } from './rate-limiter.js';

const adjectives = ['Bright', 'Quiet', 'Silver', 'Swift', 'Warm', 'Wild'];
const nouns = ['Badger', 'Finch', 'Fox', 'Heron', 'Lynx', 'Otter'];
class GeneratedUsernameConflict extends Error {}

@Injectable()
export class AnonymousAccountService {
  constructor(
    private readonly database: DatabaseService,
    private readonly auth: AuthService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async start(
    existingToken: string | null,
    clientAddress: string,
  ): Promise<{ user: PublicUser; sessionToken?: string }> {
    if (existingToken) {
      const viewer = await this.auth.currentUser(existingToken).catch((error: unknown) => {
        if (error instanceof UnauthorizedException) return null;
        throw error;
      });
      if (viewer?.isAnonymous) return { user: viewer };
      if (viewer) throw new ConflictException('Sign out before starting an anonymous profile.');
    }
    this.rateLimiter.consume('anonymous-start-ip', clientAddress, 12, 15 * 60 * 1_000);

    const sessionToken = createOpaqueToken();
    const tokenHash = hashOpaqueToken(sessionToken);
    const expiresAt = new Date(Date.now() + AUTH_SESSION_LIFETIME_MS);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const userId = randomUUID();
      const displayName = `${adjectives[randomInt(adjectives.length)]} ${nouns[randomInt(nouns.length)]}`;
      const username = `anon_${randomBytes(8).toString('hex')}`;
      try {
        const user = await this.database.db.transaction(async (tx) => {
          await tx.insert(users).values({ id: userId, isAnonymous: true });
          const [profile] = await tx.insert(profiles).values({
            userId,
            username,
            displayName,
            showPresenceToFriends: false,
          }).onConflictDoNothing().returning({ userId: profiles.userId });
          if (!profile) throw new GeneratedUsernameConflict();
          await tx.insert(sessions).values({ userId, tokenHash, expiresAt });
          return getPublicUserWith(tx, userId);
        });
        return { user, sessionToken };
      } catch (error) {
        if (!(error instanceof GeneratedUsernameConflict)) throw error;
      }
    }
    throw new ServiceUnavailableException('Could not generate a profile. Try again.');
  }
}
