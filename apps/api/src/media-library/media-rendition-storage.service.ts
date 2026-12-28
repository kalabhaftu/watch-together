import { constants, createReadStream } from 'node:fs';
import { lstat, open, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable } from '@nestjs/common';
import {
  assertMediaRenditionIds,
  assertMediaStorageUuid,
  assertRealMediaDirectory,
  ensurePrivateMediaDirectory,
  getMediaStorageOwnerPath,
  getMediaStorageProcessingInputRoot,
  getMediaStorageProcessingRenditionsRoot,
  getMediaStorageRenditionAssetPath,
  getMediaStorageRenditionFilePath,
  getMediaStorageRenditionProfilePath,
  getMediaStorageRoot,
  isMissingMediaStorageError,
  MEDIA_STORAGE_UUID_PATTERN,
  MEDIA_PROCESSING_ATTEMPT_PATTERN,
  MAX_MEDIA_RENDITION_PLAYLIST_BYTES,
} from './media-storage-paths.js';
import type { MediaRenditionProfile } from '../../../../packages/contracts/media-processing.js';

export type ProcessingRenditionAttempt = {
  path: string;
  modifiedAt: Date;
};

export type RenditionPromotionMarker = {
  ownerId: string;
  assetId: string;
  value: string;
};

@Injectable()
export class LocalMediaRenditionStorageService {
  async listProcessingInputAttempts(): Promise<ProcessingRenditionAttempt[]> {
    return this.listProcessingAttempts(getMediaStorageProcessingInputRoot());
  }

  async deleteProcessingInputAttempt(attemptPath: string, olderThan: Date): Promise<boolean> {
    return this.deleteProcessingAttempt(getMediaStorageProcessingInputRoot(), attemptPath, olderThan);
  }

  async listProcessingRenditionAttempts(): Promise<ProcessingRenditionAttempt[]> {
    return this.listProcessingAttempts(getMediaStorageProcessingRenditionsRoot());
  }

  async deleteProcessingRenditionAttempt(attemptPath: string, olderThan: Date): Promise<boolean> {
    return this.deleteProcessingAttempt(getMediaStorageProcessingRenditionsRoot(), attemptPath, olderThan);
  }

  async listRenditionPromotionMarkers(): Promise<RenditionPromotionMarker[]> {
    const root = getMediaStorageRoot();
    await ensurePrivateMediaDirectory(root);
    const owners = await readdir(root, { withFileTypes: true });
    const markers: RenditionPromotionMarker[] = [];
    for (const owner of owners) {
      if (!owner.isDirectory() || !MEDIA_STORAGE_UUID_PATTERN.test(owner.name)) continue;
      const ownerId = owner.name.toLowerCase();
      const ownerPath = getMediaStorageOwnerPath(ownerId);
      const renditionRoot = join(ownerPath, 'renditions');
      try {
        await assertRealMediaDirectory(ownerPath);
        await assertRealMediaDirectory(renditionRoot);
      } catch (error) {
        if (isMissingMediaStorageError(error)) continue;
        throw error;
      }
      const assets = await readdir(renditionRoot, { withFileTypes: true });
      for (const asset of assets) {
        if (!asset.isDirectory() || asset.isSymbolicLink() || !MEDIA_STORAGE_UUID_PATTERN.test(asset.name)) continue;
        const assetId = asset.name.toLowerCase();
        const assetPath = getMediaStorageRenditionAssetPath(ownerId, assetId);
        await assertRealMediaDirectory(assetPath);
        const markerPath = join(assetPath, '.processing-attempt');
        let before;
        try {
          before = await lstat(markerPath);
        } catch (error) {
          if (isMissingMediaStorageError(error)) continue;
          throw error;
        }
        if (!before.isFile() || before.isSymbolicLink() || before.size > 128) continue;
        const handle = await open(markerPath, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
        let value: string;
        try {
          const opened = await handle.stat();
          if (!opened.isFile() || opened.dev !== before.dev || opened.ino !== before.ino || opened.size !== before.size) continue;
          value = await handle.readFile('utf8');
        } finally {
          await handle.close();
        }
        if (MEDIA_PROCESSING_ATTEMPT_PATTERN.test(value)) {
          markers.push({ ownerId, assetId, value: value.toLowerCase() });
        }
      }
    }
    return markers;
  }

  async deleteRenditionPromotionMarker(ownerId: string, assetId: string, expectedValue: string, discardFiles = false): Promise<void> {
    assertMediaStorageUuid(ownerId);
    assertMediaStorageUuid(assetId);
    if (!MEDIA_PROCESSING_ATTEMPT_PATTERN.test(expectedValue)) throw new Error('MEDIA_PROCESSING_ATTEMPT_INVALID');
    const assetPath = getMediaStorageRenditionAssetPath(ownerId, assetId);
    await assertRealMediaDirectory(getMediaStorageOwnerPath(ownerId));
    await assertRealMediaDirectory(join(getMediaStorageOwnerPath(ownerId), 'renditions'));
    await assertRealMediaDirectory(assetPath);
    const markerPath = join(assetPath, '.processing-attempt');
    let before;
    try {
      before = await lstat(markerPath);
    } catch (error) {
      if (isMissingMediaStorageError(error)) return;
      throw error;
    }
    if (!before.isFile() || before.isSymbolicLink() || before.size > 128) return;
    const handle = await open(markerPath, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    try {
      const opened = await handle.stat();
      if (!opened.isFile() || opened.dev !== before.dev || opened.ino !== before.ino || opened.size !== before.size ||
        (await handle.readFile('utf8')).toLowerCase() !== expectedValue.toLowerCase()) return;
    } finally {
      await handle.close();
    }
    const current = await lstat(markerPath);
    if (!current.isFile() || current.isSymbolicLink() || current.dev !== before.dev || current.ino !== before.ino ||
      current.size !== before.size) return;
    if (discardFiles) await rm(assetPath, { recursive: true, force: true });
    else await rm(markerPath, { force: true });
  }

  renditionStorageKey(ownerId: string, assetId: string, profile: MediaRenditionProfile): string {
    assertMediaRenditionIds(ownerId, assetId, profile);
    return `${ownerId.toLowerCase()}/renditions/${assetId.toLowerCase()}/${profile}`;
  }

  async openRenditionFile(
    ownerId: string,
    assetId: string,
    profile: MediaRenditionProfile,
    fileName: string,
  ): Promise<{ stream: ReturnType<typeof createReadStream>; sizeBytes: number }> {
    const path = getMediaStorageRenditionFilePath(ownerId, assetId, profile, fileName);
    const ownerPath = getMediaStorageOwnerPath(ownerId);
    const directoryPaths = [
      getMediaStorageRoot(),
      ownerPath,
      join(ownerPath, 'renditions'),
      getMediaStorageRenditionAssetPath(ownerId, assetId),
      getMediaStorageRenditionProfilePath(ownerId, assetId, profile),
    ];
    for (const directoryPath of directoryPaths) await assertRealMediaDirectory(directoryPath);
    const beforeOpen = await lstat(path);
    if (!beforeOpen.isFile() || beforeOpen.isSymbolicLink()) throw new Error('MEDIA_RENDITION_FILE_INVALID');
    const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    try {
      const opened = await handle.stat();
      if (!opened.isFile() || opened.dev !== beforeOpen.dev || opened.ino !== beforeOpen.ino ||
        opened.size !== beforeOpen.size) throw new Error('MEDIA_RENDITION_FILE_INVALID');
      return {
        stream: handle.createReadStream({ autoClose: true }),
        sizeBytes: opened.size,
      };
    } catch (error) {
      await handle.close().catch(() => undefined);
      throw error;
    }
  }

  async openThumbnailFile(
    ownerId: string,
    assetId: string,
  ): Promise<{ stream: ReturnType<typeof createReadStream>; sizeBytes: number }> {
    assertMediaStorageUuid(ownerId);
    assertMediaStorageUuid(assetId);
    const ownerPath = getMediaStorageOwnerPath(ownerId);
    const assetPath = getMediaStorageRenditionAssetPath(ownerId, assetId);
    const path = join(assetPath, 'thumbnail.jpg');
    for (const directoryPath of [
      getMediaStorageRoot(),
      ownerPath,
      join(ownerPath, 'renditions'),
      assetPath,
    ]) await assertRealMediaDirectory(directoryPath);
    const beforeOpen = await lstat(path);
    if (!beforeOpen.isFile() || beforeOpen.isSymbolicLink()) throw new Error('MEDIA_THUMBNAIL_FILE_INVALID');
    const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    try {
      const opened = await handle.stat();
      if (!opened.isFile() || opened.dev !== beforeOpen.dev || opened.ino !== beforeOpen.ino ||
        opened.size !== beforeOpen.size) throw new Error('MEDIA_THUMBNAIL_FILE_INVALID');
      return { stream: handle.createReadStream({ autoClose: true }), sizeBytes: opened.size };
    } catch (error) {
      await handle.close().catch(() => undefined);
      throw error;
    }
  }

  async readRenditionPlaylist(ownerId: string, assetId: string, profile: MediaRenditionProfile, fileName = 'index.m3u8'): Promise<string> {
    const opened = await this.openRenditionFile(ownerId, assetId, profile, fileName);
    if (opened.sizeBytes < 1 || opened.sizeBytes > MAX_MEDIA_RENDITION_PLAYLIST_BYTES) {
      opened.stream.destroy();
      throw new Error('MEDIA_RENDITION_PLAYLIST_INVALID');
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const value of opened.stream) {
      const chunk = Buffer.isBuffer(value) ? value : Buffer.from(value);
      size += chunk.byteLength;
      if (size > MAX_MEDIA_RENDITION_PLAYLIST_BYTES) throw new Error('MEDIA_RENDITION_PLAYLIST_INVALID');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks, size).toString('utf8');
  }

  async listRenditionAssetIds(ownerId: string): Promise<string[]> {
    const renditionRoot = join(getMediaStorageOwnerPath(ownerId), 'renditions');
    try {
      const entries = await readdir(renditionRoot, { withFileTypes: true });
      return entries
        .filter((entry) => entry.isDirectory() && !entry.isSymbolicLink() && MEDIA_STORAGE_UUID_PATTERN.test(entry.name))
        .map((entry) => entry.name.toLowerCase());
    } catch (error) {
      if (isMissingMediaStorageError(error)) return [];
      throw error;
    }
  }

  async deleteRenditionAsset(ownerId: string, assetId: string): Promise<void> {
    await rm(getMediaStorageRenditionAssetPath(ownerId, assetId), { recursive: true, force: true });
  }

  async deleteRenditionThumbnail(ownerId: string, assetId: string): Promise<void> {
    const ownerPath = getMediaStorageOwnerPath(ownerId);
    const assetPath = getMediaStorageRenditionAssetPath(ownerId, assetId);
    try {
      await assertRealMediaDirectory(ownerPath);
      await assertRealMediaDirectory(join(ownerPath, 'renditions'));
      await assertRealMediaDirectory(assetPath);
    } catch (error) {
      if (isMissingMediaStorageError(error)) return;
      throw error;
    }
    const path = join(assetPath, 'thumbnail.jpg');
    try {
      const info = await lstat(path);
      if (info.isFile() || info.isSymbolicLink()) await rm(path, { force: true });
    } catch (error) {
      if (!isMissingMediaStorageError(error)) throw error;
    }
  }

  private async listProcessingAttempts(path: string): Promise<ProcessingRenditionAttempt[]> {
    try {
      await assertRealMediaDirectory(path);
      const entries = await readdir(path, { withFileTypes: true });
      const attempts: ProcessingRenditionAttempt[] = [];
      for (const entry of entries) {
        if (!MEDIA_PROCESSING_ATTEMPT_PATTERN.test(entry.name)) continue;
        const entryPath = join(path, entry.name);
        const info = await lstat(entryPath);
        if (!info.isDirectory() || info.isSymbolicLink()) continue;
        attempts.push({ path: entry.name.toLowerCase(), modifiedAt: info.mtime });
      }
      return attempts;
    } catch (error) {
      if (isMissingMediaStorageError(error)) return [];
      throw error;
    }
  }

  private async deleteProcessingAttempt(path: string, attemptPath: string, olderThan: Date): Promise<boolean> {
    if (!MEDIA_PROCESSING_ATTEMPT_PATTERN.test(attemptPath)) throw new Error('MEDIA_PROCESSING_ATTEMPT_INVALID');
    await assertRealMediaDirectory(path);
    const attemptDirectory = join(path, attemptPath.toLowerCase());
    let info;
    try {
      info = await lstat(attemptDirectory);
    } catch (error) {
      if (isMissingMediaStorageError(error)) return false;
      throw error;
    }
    if (!info.isDirectory() || info.isSymbolicLink() || info.mtime >= olderThan) return false;
    await rm(attemptDirectory, { recursive: true, force: true });
    return true;
  }
}
