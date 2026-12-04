import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { profilePhotos, users } from '../database/schema.js';
import { ProfilePhotoStorageService } from './profile-photo-storage.service.js';

const RECONCILE_INTERVAL_MS = 5 * 60 * 1_000;
const ORPHAN_GRACE_PERIOD_MS = 15 * 60 * 1_000;
const RECONCILE_BATCH_SIZE = 200;

@Injectable()
export class ProfilePhotoStorageReconcilerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(ProfilePhotoStorageReconcilerService.name);
  private timer: ReturnType<typeof setInterval> | undefined;
  private running = false;

  constructor(
    private readonly database: DatabaseService,
    private readonly storage: ProfilePhotoStorageService,
  ) {}

  onApplicationBootstrap(): void {
    void this.reconcile();
    this.timer = setInterval(() => void this.reconcile(), RECONCILE_INTERVAL_MS);
    this.timer.unref?.();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async reconcile(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const ownerIds = await this.storage.listOwnerIds();
      const cutoff = new Date(Date.now() - ORPHAN_GRACE_PERIOD_MS);
      for (let offset = 0; offset < ownerIds.length; offset += RECONCILE_BATCH_SIZE) {
        const batch = ownerIds.slice(offset, offset + RECONCILE_BATCH_SIZE);
        const activeOwners = await this.database.db
          .select({ id: users.id, storageKey: profilePhotos.storageKey })
          .from(users)
          .leftJoin(profilePhotos, eq(profilePhotos.userId, users.id))
          .where(and(inArray(users.id, batch), isNull(users.deletedAt)));
        for (const owner of activeOwners) {
          await this.storage.removeOrphans(owner.id, owner.storageKey, cutoff);
        }
      }
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
        ? error.code
        : 'unknown';
      this.logger.warn(`Profile photo orphan cleanup could not finish (${code}).`);
    } finally {
      this.running = false;
    }
  }
}
