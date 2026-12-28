import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { DiscoveryPrivacy } from '../../../../packages/contracts/discovery-privacy.js';
import { DatabaseService } from '../database/database.service.js';
import { profiles, users } from '../database/schema.js';
import { AuthService } from './auth.service.js';
import { AuthRateLimiter } from './rate-limiter.js';

@Injectable()
export class AccountDiscoveryPrivacyService {
  constructor(
    private readonly auth: AuthService,
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async read(sessionToken: string | null): Promise<DiscoveryPrivacy> {
    const user = await this.requireAccount(sessionToken);
    const [profile] = await this.database.db
      .select({ findableByUsername: profiles.findableByUsername })
      .from(profiles)
      .where(eq(profiles.userId, user.id))
      .limit(1);
    if (!profile) throw new UnauthorizedException('Authentication required.');
    return profile;
  }

  async update(sessionToken: string | null, input: DiscoveryPrivacy): Promise<DiscoveryPrivacy> {
    const user = await this.requireAccount(sessionToken);
    await this.rateLimiter.consumeShared('discovery-privacy-update', user.id, 20, 60 * 60 * 1_000);
    return this.database.db.transaction(async (tx) => {
      const [account] = await tx
        .select({ id: users.id, isGuest: users.isGuest, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, user.id))
        .for('update')
        .limit(1);
      if (!account || account.deletedAt || account.isGuest) throw new UnauthorizedException('Authentication required.');
      const [profile] = await tx
        .update(profiles)
        .set({ findableByUsername: input.findableByUsername, updatedAt: new Date() })
        .where(eq(profiles.userId, account.id))
        .returning({ findableByUsername: profiles.findableByUsername });
      if (!profile) throw new UnauthorizedException('Authentication required.');
      return profile;
    });
  }

  private async requireAccount(sessionToken: string | null) {
    const user = await this.auth.currentUser(sessionToken);
    if (user.isGuest) throw new ForbiddenException('A registered account is required.');
    return user;
  }
}
