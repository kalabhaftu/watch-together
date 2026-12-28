import { Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { and, eq, isNull, or } from 'drizzle-orm';
import type { Readable } from 'node:stream';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { profilePhotos, userBlocks, users } from '../database/schema.js';
import { ProfilePhotoStorageService } from './profile-photo-storage.service.js';
import { reservePrivateMediaStorage } from '../media-storage/media-storage-quota.js';

const PROFILE_PHOTO_MUTATIONS_PER_HOUR = 30;

@Injectable()
export class ProfilePhotosService {
  private readonly logger = new Logger(ProfilePhotosService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly storage: ProfilePhotoStorageService,
  ) {}

  async save(userId: string, body: Readable): Promise<{ saved: true }> {
    await this.rateLimiter.consumeShared('profile-photo-save', userId, PROFILE_PHOTO_MUTATIONS_PER_HOUR, 60 * 60 * 1_000);
    const staged = await this.storage.stage(userId, body);
    let previousStorageKey: string | null;

    try {
      previousStorageKey = await this.database.db.transaction(async (tx) => {
        const [account] = await tx
          .select({ isGuest: users.isGuest, emailVerifiedAt: users.emailVerifiedAt, deletedAt: users.deletedAt })
          .from(users)
          .where(eq(users.id, userId))
          .for('update')
          .limit(1);
        if (!account || account.deletedAt || (!account.isGuest && !account.emailVerifiedAt)) {
          throw new UnauthorizedException('Authentication required.');
        }

        const [currentPhoto] = await tx
          .select({ storageKey: profilePhotos.storageKey, sizeBytes: profilePhotos.sizeBytes })
          .from(profilePhotos)
          .where(eq(profilePhotos.userId, userId))
          .limit(1);

        await reservePrivateMediaStorage(tx, {
          addedBytes: staged.sizeBytes,
          replacedProfilePhotoBytes: currentPhoto?.sizeBytes ?? 0,
        });
        await this.storage.publish(userId, staged);
        await tx.insert(profilePhotos).values({
          userId,
          storageKey: staged.storageKey,
          sizeBytes: staged.sizeBytes,
          sha256: staged.sha256,
          updatedAt: new Date(),
        }).onConflictDoUpdate({
          target: profilePhotos.userId,
          set: {
            storageKey: staged.storageKey,
            sizeBytes: staged.sizeBytes,
            sha256: staged.sha256,
            updatedAt: new Date(),
          },
        });
        return currentPhoto?.storageKey ?? null;
      });
    } catch (error) {
      await this.storage.discard(userId, staged).catch(() => {
        this.logger.warn('A staged profile photo could not be removed after a failed update.');
      });
      throw error;
    }

    if (previousStorageKey && previousStorageKey !== staged.storageKey) {
      await this.storage.delete(userId, previousStorageKey).catch(() => {
        this.logger.warn('An old profile photo could not be removed; orphan reconciliation will retry.');
      });
    }
    return { saved: true };
  }

  async remove(userId: string): Promise<{ removed: true }> {
    await this.rateLimiter.consumeShared('profile-photo-mutation', userId, PROFILE_PHOTO_MUTATIONS_PER_HOUR, 60 * 60 * 1_000);
    const storageKey = await this.database.db.transaction(async (tx) => {
      const [account] = await tx
        .select({ isGuest: users.isGuest, emailVerifiedAt: users.emailVerifiedAt, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!account || account.deletedAt || (!account.isGuest && !account.emailVerifiedAt)) {
        throw new UnauthorizedException('Authentication required.');
      }

      const [photo] = await tx
        .select({ storageKey: profilePhotos.storageKey })
        .from(profilePhotos)
        .where(eq(profilePhotos.userId, userId))
        .limit(1);
      await tx.delete(profilePhotos).where(eq(profilePhotos.userId, userId));
      return photo?.storageKey ?? null;
    });

    if (storageKey) {
      await this.storage.delete(userId, storageKey).catch(() => {
        this.logger.warn('A removed profile photo could not be deleted; orphan reconciliation will retry.');
      });
    }
    return { removed: true };
  }

  async availabilityForViewer(viewerId: string, targetId: string): Promise<{ available: boolean }> {
    const [photo] = await this.database.db
      .select({ storageKey: profilePhotos.storageKey })
      .from(profilePhotos)
      .where(eq(profilePhotos.userId, targetId))
      .limit(1);
    if (!photo?.storageKey) return { available: false };
    if (viewerId !== targetId) {
      const [block] = await this.database.db
        .select({ blockerId: userBlocks.blockerId })
        .from(userBlocks)
        .where(or(
          and(eq(userBlocks.blockerId, viewerId), eq(userBlocks.blockedId, targetId)),
          and(eq(userBlocks.blockerId, targetId), eq(userBlocks.blockedId, viewerId)),
        ))
        .limit(1);
      if (block) return { available: false };
    }
    return { available: true };
  }

  async openForViewer(viewerId: string, targetId: string) {
    const [photo] = await this.database.db
      .select({
        storageKey: profilePhotos.storageKey,
        sizeBytes: profilePhotos.sizeBytes,
        sha256: profilePhotos.sha256,
      })
      .from(users)
      .leftJoin(profilePhotos, eq(profilePhotos.userId, users.id))
      .where(and(eq(users.id, targetId), isNull(users.deletedAt)))
      .limit(1);
    if (!photo?.storageKey || photo.sizeBytes === null || photo.sha256 === null) {
      throw new NotFoundException('Profile photo not found.');
    }

    if (viewerId !== targetId) {
      const [block] = await this.database.db
        .select({ blockerId: userBlocks.blockerId })
        .from(userBlocks)
        .where(or(
          and(eq(userBlocks.blockerId, viewerId), eq(userBlocks.blockedId, targetId)),
          and(eq(userBlocks.blockerId, targetId), eq(userBlocks.blockedId, viewerId)),
        ))
        .limit(1);
      if (block) throw new NotFoundException('Profile photo not found.');
    }

    try {
      const body = await this.storage.open(targetId, photo.storageKey, photo.sizeBytes);
      return { body, sizeBytes: photo.sizeBytes, sha256: photo.sha256 };
    } catch {
      throw new NotFoundException('Profile photo not found.');
    }
  }
}
