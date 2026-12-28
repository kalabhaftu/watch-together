import type { Readable } from 'node:stream';
import {
  MEDIA_ORIGINAL_PREFIX,
  mediaOriginalKey,
  mediaOriginalOwner,
  mediaOriginalOwnerPrefix,
} from '../../../../packages/contracts/media-original-storage.js';
import { S3ObjectStore } from '../object-storage/s3-object-store.js';

/** Durable originals only. Upload parts and processing inputs remain on local disk. */
export class MediaOriginalObjectStorage {
  private readonly store = S3ObjectStore.fromEnvironment();

  get enabled(): boolean { return this.store !== null; }

  async publish(ownerId: string, assetId: string, stream: Readable, size: number, sha256: string): Promise<void> {
    if (!this.store) throw new Error('MEDIA_OBJECT_STORAGE_DISABLED');
    await this.store.put(mediaOriginalKey(ownerId, assetId), stream, size, sha256);
  }

  async open(ownerId: string, assetId: string, range?: { start: number; end: number }): Promise<Readable> {
    if (!this.store) throw new Error('MEDIA_OBJECT_STORAGE_DISABLED');
    const key = mediaOriginalKey(ownerId, assetId);
    return (range ? await this.store.openRange(key, range) : await this.store.open(key)).stream;
  }

  async size(ownerId: string, assetId: string): Promise<number> {
    if (!this.store) throw new Error('MEDIA_OBJECT_STORAGE_DISABLED');
    return this.store.head(mediaOriginalKey(ownerId, assetId));
  }

  async remove(ownerId: string, assetId: string): Promise<void> {
    if (this.store) await this.store.remove(mediaOriginalKey(ownerId, assetId));
  }

  async removeOwner(ownerId: string): Promise<void> {
    if (!this.store) return;
    const objects = await this.store.list(mediaOriginalOwnerPrefix(ownerId));
    for (const object of objects) {
      if (mediaOriginalOwner(object.key) === ownerId.toLowerCase()) await this.store.remove(object.key);
    }
  }

  async listOwners(): Promise<string[]> {
    if (!this.store) return [];
    const owners = new Set<string>();
    for (const object of await this.store.list(MEDIA_ORIGINAL_PREFIX)) {
      const owner = mediaOriginalOwner(object.key);
      if (owner) owners.add(owner);
    }
    return [...owners];
  }
}
