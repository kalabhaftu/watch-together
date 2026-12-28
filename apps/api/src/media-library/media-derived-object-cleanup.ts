import {
  MEDIA_DERIVED_PREFIX, mediaDerivedAssetPrefix, mediaDerivedAttemptPrefix,
  mediaDerivedOwnerPrefix, readMediaDerivedObjectKey,
} from '../../../../packages/contracts/media-rendition-object-storage.js';
import { S3ObjectStore } from '../object-storage/s3-object-store.js';

export type DerivedAttempt = { ownerId: string; assetId: string; attemptId: string; modifiedAt: Date };

/** Deletes recognized application keys. The caller checks database ownership first. */
export class MediaDerivedObjectCleanup {
  private readonly store = S3ObjectStore.fromEnvironment();
  get enabled(): boolean { return this.store !== null; }

  async removeAsset(ownerId: string, assetId: string): Promise<void> {
    await this.removePrefix(mediaDerivedAssetPrefix(ownerId, assetId));
  }
  async removeOwner(ownerId: string): Promise<void> {
    await this.removePrefix(mediaDerivedOwnerPrefix(ownerId));
  }
  async removeAttempt(attempt: Pick<DerivedAttempt, 'ownerId' | 'assetId' | 'attemptId'>): Promise<void> {
    await this.removePrefix(mediaDerivedAttemptPrefix(attempt.ownerId, attempt.assetId, attempt.attemptId));
  }
  async listAttempts(): Promise<DerivedAttempt[]> {
    if (!this.store) return [];
    const attempts = new Map<string, DerivedAttempt>();
    for await (const object of this.store.iterate(MEDIA_DERIVED_PREFIX)) {
      const parsed = readMediaDerivedObjectKey(object.key);
      if (!parsed) continue;
      const key = `${parsed.ownerId}/${parsed.assetId}/${parsed.attemptId}`;
      const current = attempts.get(key);
      if (!current || object.modifiedAt > current.modifiedAt) {
        attempts.set(key, { ownerId: parsed.ownerId, assetId: parsed.assetId, attemptId: parsed.attemptId, modifiedAt: object.modifiedAt });
      }
      if (attempts.size > 100_000) throw new Error('MEDIA_DERIVED_ATTEMPT_LIMIT');
    }
    return [...attempts.values()];
  }

  private async removePrefix(prefix: string): Promise<void> {
    if (!this.store) throw new Error('MEDIA_OBJECT_STORAGE_DISABLED');
    const keys: string[] = [];
    for await (const object of this.store.iterate(prefix)) {
      if (readMediaDerivedObjectKey(object.key)) keys.push(object.key);
      if (keys.length > 1_000_000) throw new Error('MEDIA_DERIVED_OBJECT_LIMIT');
    }
    for (let offset = 0; offset < keys.length; offset += 12) {
      await Promise.all(keys.slice(offset, offset + 12).map((key) => this.store!.remove(key)));
    }
  }
}
