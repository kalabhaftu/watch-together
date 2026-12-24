import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { createOpaqueToken } from '../auth/crypto.js';
import { authChallenges, authEmailOutbox, profilePhotos, profiles, sessions, users } from '../database/schema.js';
import type { AccountDeletionTransaction } from './account-deletion.types.js';

@Injectable()
export class AccountDeletionIdentityService {
  async anonymize(
    tx: AccountDeletionTransaction,
    userId: string,
    now: Date,
    isGuest: boolean,
  ): Promise<void> {
    const username = `deleted_${createOpaqueToken().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16)}`;
    await tx.update(users).set({
      email: isGuest ? null : `deleted+${userId}@deleted.invalid`,
      passwordHash: isGuest ? null : `deleted$${createOpaqueToken()}`,
      emailVerifiedAt: null,
      deletedAt: now,
      updatedAt: now,
    }).where(eq(users.id, userId));

    await tx.update(profiles).set({
      username,
      displayName: 'Deleted account',
      bio: null,
      showPresenceToFriends: false,
      customStatus: null,
      dataSaverMode: 'auto',
      youtubeControlsMode: 'watch',
      updatedAt: now,
    }).where(eq(profiles.userId, userId));

    await tx.delete(profilePhotos).where(eq(profilePhotos.userId, userId));
    await tx.delete(sessions).where(eq(sessions.userId, userId));
    await tx.delete(authChallenges).where(eq(authChallenges.userId, userId));
    await tx.delete(authEmailOutbox).where(eq(authEmailOutbox.userId, userId));
  }
}
