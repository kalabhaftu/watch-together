import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { profiles, users } from '../database/schema.js';
import { AuthService } from './auth.service.js';
import type {
  UpdateProfileInput,
  UpdateSettingsInput,
  UserSettings,
} from './account-settings.contracts.js';
import { isUniqueViolation } from './database-errors.js';
import { normalizeDisplayName, normalizeUsername } from './profile-validation.js';
import { AuthRateLimiter } from './rate-limiter.js';

@Injectable()
export class AccountSettingsService {
  constructor(
    private readonly auth: AuthService,
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async updateProfile(sessionToken: string | null, input: UpdateProfileInput) {
    const currentUser = await this.auth.currentUser(sessionToken);
    await this.rateLimiter.consumeShared('profile-update', currentUser.id, 20, 60 * 60 * 1_000);

    const changes = {
      ...(input.username === undefined ? {} : { username: normalizeUsername(input.username) }),
      ...(input.displayName === undefined ? {} : { displayName: normalizeDisplayName(input.displayName) }),
    };
    if (!Object.keys(changes).length) throw new BadRequestException('Enter a username or display name to update.');

    try {
      await this.database.db.transaction(async (tx) => {
        const [account] = await tx
          .select({ id: users.id, deletedAt: users.deletedAt })
          .from(users)
          .where(eq(users.id, currentUser.id))
          .for('update')
          .limit(1);
        if (!account || account.deletedAt) throw new UnauthorizedException('Authentication required.');

        await tx
          .update(profiles)
          .set({ ...changes, updatedAt: new Date() })
          .where(eq(profiles.userId, currentUser.id));
      });
    } catch (error) {
      if (isUniqueViolation(error, 'profiles_username_lower_unique')) {
        throw new ConflictException({ code: 'USERNAME_UNAVAILABLE', message: 'That username is unavailable. Choose another username.' });
      }
      throw error;
    }

    return this.auth.currentUser(sessionToken);
  }

  async settings(sessionToken: string | null): Promise<UserSettings> {
    const currentUser = await this.auth.currentUser(sessionToken);
    const [profile] = await this.database.db
      .select({
        showPresenceToFriends: profiles.showPresenceToFriends,
        customStatus: profiles.customStatus,
        dataSaverMode: profiles.dataSaverMode,
        youtubeControlsMode: profiles.youtubeControlsMode,
      })
      .from(profiles)
      .where(eq(profiles.userId, currentUser.id))
      .limit(1);
    return {
      showPresenceToFriends: profile?.showPresenceToFriends ?? true,
      customStatus: profile?.customStatus ?? null,
      dataSaverMode: profile?.dataSaverMode ?? 'auto',
      youtubeControlsMode: profile?.youtubeControlsMode ?? 'watch',
    };
  }

  async updateSettings(
    sessionToken: string | null,
    input: UpdateSettingsInput,
  ): Promise<UserSettings> {
    const currentUser = await this.auth.currentUser(sessionToken);
    await this.rateLimiter.consumeShared('settings-update', currentUser.id, 20, 60 * 60 * 1_000);
    const profile = await this.database.db.transaction(async (tx) => {
      const [account] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, currentUser.id))
        .for('update')
        .limit(1);
      if (!account || account.deletedAt) throw new UnauthorizedException('Authentication required.');

      const [updatedProfile] = await tx
        .update(profiles)
        .set({ ...input, updatedAt: new Date() })
        .where(eq(profiles.userId, currentUser.id))
        .returning({
          showPresenceToFriends: profiles.showPresenceToFriends,
          customStatus: profiles.customStatus,
          dataSaverMode: profiles.dataSaverMode,
          youtubeControlsMode: profiles.youtubeControlsMode,
        });
      return updatedProfile;
    });
    return {
      showPresenceToFriends: profile?.showPresenceToFriends ?? true,
      customStatus: profile?.customStatus ?? null,
      dataSaverMode: profile?.dataSaverMode ?? 'auto',
      youtubeControlsMode: profile?.youtubeControlsMode ?? 'watch',
    };
  }
}
