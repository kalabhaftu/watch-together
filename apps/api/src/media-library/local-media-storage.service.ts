import { createReadStream, createWriteStream } from 'node:fs';
import { lstat, open, readdir, rename, rm, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Injectable } from '@nestjs/common';
import { pipeline } from 'node:stream/promises';
import { Transform, type Readable } from 'node:stream';
import { createHash, randomUUID } from 'node:crypto';
import {
  MEDIA_STORAGE_UUID_PATTERN,
  getMediaStorageAssetPath,
  getMediaStorageOwnerPath,
  getMediaStoragePartPath,
  getMediaStorageProcessingInputRoot,
  getMediaStorageProcessingRenditionsRoot,
  getMediaStorageRoot,
  getMediaStorageUploadPath,
  isMissingMediaStorageError,
  ensurePrivateMediaDirectory,
} from './media-storage-paths.js';
import { LocalMediaRenditionStorageService } from './media-rendition-storage.service.js';
import { MediaOriginalObjectStorage } from './media-original-object-storage.js';
import { MediaDerivedObjectCleanup } from './media-derived-object-cleanup.js';
import { mediaOriginalStorageKey } from '../../../../packages/contracts/media-original-storage.js';

export type StagedMediaPart = {
  temporaryPath: string;
  sizeBytes: number;
  sha256: string;
};

export type MediaPartFile = {
  partNumber: number;
  sizeBytes: number;
  sha256: string;
};

export class MediaStoragePartError extends Error {
  constructor(readonly partNumber: number, readonly reason: 'missing' | 'corrupt') {
    super(`MEDIA_STORAGE_PART_${reason.toUpperCase()}`);
  }
}

export type AssembledMediaFile = {
  storageKey: string;
  sizeBytes: number;
  sha256: string;
};

@Injectable()
export class LocalMediaStorageService {
  private readonly root = getMediaStorageRoot();
  private readonly originals = new MediaOriginalObjectStorage();
  private readonly derived = new MediaDerivedObjectCleanup();

  constructor(private readonly renditionStorage: LocalMediaRenditionStorageService) {}

  storageKey(ownerId: string, assetId: string): string {
    getMediaStorageOwnerPath(ownerId);
    getMediaStorageAssetPath(ownerId, assetId);
    return `${ownerId.toLowerCase()}/${assetId.toLowerCase()}`;
  }

  get remoteOriginalsEnabled(): boolean { return this.originals.enabled; }

  async ensureReady(): Promise<void> {
    await ensurePrivateMediaDirectory(this.root);
    await ensurePrivateMediaDirectory(getMediaStorageProcessingInputRoot());
    await ensurePrivateMediaDirectory(getMediaStorageProcessingRenditionsRoot());
  }

  async stagePart(
    ownerId: string,
    uploadId: string,
    partNumber: number,
    body: Readable,
    expectedBytes: number,
    expectedSha256: string,
  ): Promise<StagedMediaPart> {
    const finalPath = getMediaStoragePartPath(ownerId, uploadId, partNumber);
    const ownerPath = getMediaStorageOwnerPath(ownerId);
    await ensurePrivateMediaDirectory(ownerPath);
    await ensurePrivateMediaDirectory(join(ownerPath, 'uploads'));
    await ensurePrivateMediaDirectory(getMediaStorageUploadPath(ownerId, uploadId));
    await ensurePrivateMediaDirectory(dirname(finalPath));
    const temporaryPath = `${finalPath}.${randomUUID()}.tmp`;
    const hash = createHash('sha256');
    let sizeBytes = 0;

    const verify = new Transform({
      transform(chunk: Buffer | string, _encoding, callback) {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        sizeBytes += bytes.byteLength;
        if (sizeBytes > expectedBytes) {
          callback(new Error('MEDIA_PART_TOO_LARGE'));
          return;
        }
        hash.update(bytes);
        callback(null, bytes);
      },
    });

    try {
      await pipeline(body, verify, createWriteStream(temporaryPath, { flags: 'wx', mode: 0o600 }));
      const sha256 = hash.digest('hex');
      if (sizeBytes !== expectedBytes || sha256 !== expectedSha256) {
        throw new Error('MEDIA_PART_CHECKSUM_MISMATCH');
      }
      return { temporaryPath, sizeBytes, sha256 };
    } catch (error) {
      await rm(temporaryPath, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  async finalizePart(ownerId: string, uploadId: string, partNumber: number, staged: StagedMediaPart): Promise<void> {
    const destination = getMediaStoragePartPath(ownerId, uploadId, partNumber);
    const ownerPath = getMediaStorageOwnerPath(ownerId);
    await ensurePrivateMediaDirectory(ownerPath);
    await ensurePrivateMediaDirectory(join(ownerPath, 'uploads'));
    await ensurePrivateMediaDirectory(getMediaStorageUploadPath(ownerId, uploadId));
    await ensurePrivateMediaDirectory(dirname(destination));
    await rm(destination, { force: true });
    await rename(staged.temporaryPath, destination);
  }

  async discardStagedPart(staged: StagedMediaPart): Promise<void> {
    await rm(staged.temporaryPath, { force: true });
  }

  async hasPart(
    ownerId: string,
    uploadId: string,
    part: MediaPartFile,
    verifyChecksum = false,
  ): Promise<boolean> {
    try {
      const path = getMediaStoragePartPath(ownerId, uploadId, part.partNumber);
      const info = await stat(path);
      if (!info.isFile() || info.size !== part.sizeBytes) return false;
      if (!verifyChecksum) return true;
      const hash = createHash('sha256');
      let sizeBytes = 0;
      for await (const chunk of createReadStream(path)) {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        sizeBytes += bytes.byteLength;
        hash.update(bytes);
      }
      return sizeBytes === part.sizeBytes && hash.digest('hex') === part.sha256;
    } catch (error) {
      if (isMissingMediaStorageError(error)) return false;
      throw error;
    }
  }

  async assembleUpload(
    ownerId: string,
    uploadId: string,
    assetId: string,
    expectedSizeBytes: number,
    parts: readonly MediaPartFile[],
  ): Promise<AssembledMediaFile> {
    const storageKey = this.storageKey(ownerId, assetId);
    const destination = getMediaStorageAssetPath(ownerId, assetId);
    const ownerPath = getMediaStorageOwnerPath(ownerId);
    await ensurePrivateMediaDirectory(ownerPath);
    await ensurePrivateMediaDirectory(dirname(destination));
    await ensurePrivateMediaDirectory(join(ownerPath, 'uploads'));
    const sessionPath = getMediaStorageUploadPath(ownerId, uploadId);
    await ensurePrivateMediaDirectory(sessionPath);
    const staleAssemblies = await readdir(sessionPath, { withFileTypes: true });
    for (const entry of staleAssemblies) {
      if (entry.isFile() && /^assembled\.[0-9a-f-]{36}\.tmp$/i.test(entry.name)) {
        await rm(join(sessionPath, entry.name), { force: true });
      }
    }
    const temporaryPath = join(sessionPath, `assembled.${randomUUID()}.tmp`);
    const handle = await open(temporaryPath, 'wx', 0o600);
    const wholeHash = createHash('sha256');
    let totalBytes = 0;

    try {
      for (const part of parts) {
        const partHash = createHash('sha256');
        let partBytes = 0;
        try {
          for await (const chunk of createReadStream(getMediaStoragePartPath(ownerId, uploadId, part.partNumber))) {
            const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            partBytes += bytes.byteLength;
            totalBytes += bytes.byteLength;
            if (totalBytes > expectedSizeBytes) throw new Error('MEDIA_UPLOAD_SIZE_MISMATCH');
            partHash.update(bytes);
            wholeHash.update(bytes);
            await this.writeAll(handle, bytes);
          }
        } catch (error) {
          if (isMissingMediaStorageError(error)) throw new MediaStoragePartError(part.partNumber, 'missing');
          throw error;
        }
        if (partBytes !== part.sizeBytes || partHash.digest('hex') !== part.sha256) {
          throw new MediaStoragePartError(part.partNumber, 'corrupt');
        }
      }

      if (totalBytes !== expectedSizeBytes) throw new Error('MEDIA_UPLOAD_SIZE_MISMATCH');
      await handle.sync();
      await handle.close();
      const sha256 = wholeHash.digest('hex');
      await rm(destination, { force: true });
      if (this.originals.enabled) {
        const stream = createReadStream(temporaryPath);
        try {
          await this.originals.publish(ownerId, assetId, stream, totalBytes, sha256);
        } finally {
          stream.destroy();
        }
        await rm(temporaryPath, { force: true });
      } else {
        await rename(temporaryPath, destination);
      }
      return { storageKey: this.originals.enabled ? mediaOriginalStorageKey(ownerId, assetId, true) : storageKey,
        sizeBytes: totalBytes, sha256 };
    } catch (error) {
      await handle.close().catch(() => undefined);
      await rm(temporaryPath, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  async openAsset(ownerId: string, assetId: string, range?: { start: number; end: number }) {
    const path = getMediaStorageAssetPath(ownerId, assetId);
    try {
      const info = await lstat(path);
      if (!info.isFile() || info.isSymbolicLink()) throw new Error('MEDIA_ASSET_FILE_INVALID');
      return createReadStream(path, range);
    } catch (error) {
      if (!this.originals.enabled || !isMissingMediaStorageError(error)) throw error;
      return this.originals.open(ownerId, assetId, range);
    }
  }

  async assetSize(ownerId: string, assetId: string): Promise<number> {
    try {
      const info = await lstat(getMediaStorageAssetPath(ownerId, assetId));
      if (!info.isFile() || info.isSymbolicLink()) throw new Error('MEDIA_ASSET_FILE_INVALID');
      return info.size;
    } catch (error) {
      if (!this.originals.enabled || !isMissingMediaStorageError(error)) throw error;
      return this.originals.size(ownerId, assetId);
    }
  }

  async readAssetHeader(ownerId: string, assetId: string, maximumBytes = 12): Promise<Buffer> {
    if (!Number.isSafeInteger(maximumBytes) || maximumBytes < 1 || maximumBytes > 4096) {
      throw new Error('MEDIA_ASSET_HEADER_SIZE_INVALID');
    }
    const size = await this.assetSize(ownerId, assetId);
    if (size < 1) throw new Error('MEDIA_ASSET_FILE_INVALID');
    const stream = await this.openAsset(ownerId, assetId, { start: 0, end: Math.min(size, maximumBytes) - 1 });
    const chunks: Buffer[] = [];
    let length = 0;
    for await (const chunk of stream) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      length += bytes.length;
      if (length > maximumBytes) throw new Error('MEDIA_ASSET_HEADER_SIZE_INVALID');
      chunks.push(bytes);
    }
    return Buffer.concat(chunks);
  }

  async deleteAsset(ownerId: string, assetId: string): Promise<void> {
    if (this.derived.enabled) await this.derived.removeAsset(ownerId, assetId);
    await this.originals.remove(ownerId, assetId);
    await rm(getMediaStorageAssetPath(ownerId, assetId), { force: true });
    await this.renditionStorage.deleteRenditionAsset(ownerId, assetId);
  }

  async deleteUploadFiles(ownerId: string, uploadId: string, removePendingAssembly = false): Promise<void> {
    await rm(getMediaStorageUploadPath(ownerId, uploadId), { recursive: true, force: true });
    if (removePendingAssembly) {
      await this.originals.remove(ownerId, uploadId);
      await rm(getMediaStorageAssetPath(ownerId, uploadId), { force: true });
    }
  }

  async deletePart(ownerId: string, uploadId: string, partNumber: number): Promise<void> {
    await rm(getMediaStoragePartPath(ownerId, uploadId, partNumber), { force: true });
  }

  async deleteOwnerData(ownerId: string): Promise<void> {
    if (this.derived.enabled) await this.derived.removeOwner(ownerId);
    await this.originals.removeOwner(ownerId);
    await rm(getMediaStorageOwnerPath(ownerId), { recursive: true, force: true });
  }

  async listOwnerDirectoryIds(): Promise<string[]> {
    await ensurePrivateMediaDirectory(this.root);
    const entries = await readdir(this.root, { withFileTypes: true });
    const local = entries
      .filter((entry) => entry.isDirectory() && MEDIA_STORAGE_UUID_PATTERN.test(entry.name))
      .map((entry) => entry.name.toLowerCase());
    return [...new Set([...local, ...await this.originals.listOwners()])];
  }

  async listUploadDirectoryIds(ownerId: string): Promise<string[]> {
    const uploadRoot = join(getMediaStorageOwnerPath(ownerId), 'uploads');
    try {
      const entries = await readdir(uploadRoot, { withFileTypes: true });
      return entries
        .filter((entry) => entry.isDirectory() && MEDIA_STORAGE_UUID_PATTERN.test(entry.name))
        .map((entry) => entry.name.toLowerCase());
    } catch (error) {
      if (isMissingMediaStorageError(error)) return [];
      throw error;
    }
  }

  private async writeAll(handle: Awaited<ReturnType<typeof open>>, bytes: Buffer): Promise<void> {
    let offset = 0;
    while (offset < bytes.byteLength) {
      const result = await handle.write(bytes, offset, bytes.byteLength - offset);
      if (result.bytesWritten < 1) throw new Error('MEDIA_STORAGE_WRITE_FAILED');
      offset += result.bytesWritten;
    }
  }
}
