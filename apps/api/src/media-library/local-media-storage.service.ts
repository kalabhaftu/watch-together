import { createHash, randomUUID } from 'node:crypto';
import { constants, createReadStream, createWriteStream } from 'node:fs';
import { chmod, lstat, mkdir, open, readdir, rename, rm, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { Injectable } from '@nestjs/common';
import { pipeline } from 'node:stream/promises';
import { Transform, type Readable } from 'node:stream';
import { MAX_MEDIA_ASSET_BYTES, MEDIA_UPLOAD_PART_BYTES } from '../../../../packages/contracts/media-library.js';
import { MEDIA_RENDITION_PROFILES, type MediaRenditionProfile } from '../../../../packages/contracts/media-processing.js';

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

export type ProcessingRenditionAttempt = {
  path: string;
  modifiedAt: Date;
};

export type RenditionPromotionMarker = {
  ownerId: string;
  assetId: string;
  value: string;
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

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROCESSING_ATTEMPT_PATTERN = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
const RENDITION_FILE_PATTERN = /^(?:index\.m3u8|init\.mp4|segment_\d{5}\.m4s)$/;
const MAX_RENDITION_PLAYLIST_BYTES = 1024 * 1024;

@Injectable()
export class LocalMediaStorageService {
  private readonly root = resolve(process.env.MEDIA_STORAGE_PATH || join(process.cwd(), '.data', 'media'));

  storageKey(ownerId: string, assetId: string): string {
    this.assertUuid(ownerId);
    this.assertUuid(assetId);
    return `${ownerId.toLowerCase()}/${assetId.toLowerCase()}`;
  }

  async ensureReady(): Promise<void> {
    await this.ensurePrivateDirectory(this.root);
    await this.ensurePrivateDirectory(this.processingInputRoot());
    await this.ensurePrivateDirectory(this.processingRenditionsRoot());
  }

  async listProcessingInputAttempts(): Promise<ProcessingRenditionAttempt[]> {
    const path = this.processingInputRoot();
    try {
      await this.assertRealDirectory(path);
      const entries = await readdir(path, { withFileTypes: true });
      const attempts: ProcessingRenditionAttempt[] = [];
      for (const entry of entries) {
        if (!PROCESSING_ATTEMPT_PATTERN.test(entry.name)) continue;
        const entryPath = join(path, entry.name);
        const info = await lstat(entryPath);
        if (!info.isDirectory() || info.isSymbolicLink()) continue;
        attempts.push({ path: entry.name.toLowerCase(), modifiedAt: info.mtime });
      }
      return attempts;
    } catch (error) {
      if (this.isMissing(error)) return [];
      throw error;
    }
  }

  async deleteProcessingInputAttempt(attemptPath: string, olderThan: Date): Promise<boolean> {
    if (!PROCESSING_ATTEMPT_PATTERN.test(attemptPath)) throw new Error('MEDIA_PROCESSING_ATTEMPT_INVALID');
    await this.assertRealDirectory(this.processingInputRoot());
    const path = join(this.processingInputRoot(), attemptPath.toLowerCase());
    let info;
    try {
      info = await lstat(path);
    } catch (error) {
      if (this.isMissing(error)) return false;
      throw error;
    }
    if (!info.isDirectory() || info.isSymbolicLink() || info.mtime >= olderThan) return false;
    await rm(path, { recursive: true, force: true });
    return true;
  }

  async listProcessingRenditionAttempts(): Promise<ProcessingRenditionAttempt[]> {
    const path = this.processingRenditionsRoot();
    try {
      await this.assertRealDirectory(path);
      const entries = await readdir(path, { withFileTypes: true });
      const attempts: ProcessingRenditionAttempt[] = [];
      for (const entry of entries) {
        if (!PROCESSING_ATTEMPT_PATTERN.test(entry.name)) continue;
        const entryPath = join(path, entry.name);
        const info = await lstat(entryPath);
        if (!info.isDirectory() || info.isSymbolicLink()) continue;
        attempts.push({ path: entry.name.toLowerCase(), modifiedAt: info.mtime });
      }
      return attempts;
    } catch (error) {
      if (this.isMissing(error)) return [];
      throw error;
    }
  }

  async deleteProcessingRenditionAttempt(attemptPath: string, olderThan: Date): Promise<boolean> {
    if (!PROCESSING_ATTEMPT_PATTERN.test(attemptPath)) throw new Error('MEDIA_PROCESSING_ATTEMPT_INVALID');
    await this.assertRealDirectory(this.processingRenditionsRoot());
    const path = join(this.processingRenditionsRoot(), attemptPath.toLowerCase());
    let info;
    try {
      info = await lstat(path);
    } catch (error) {
      if (this.isMissing(error)) return false;
      throw error;
    }
    if (!info.isDirectory() || info.isSymbolicLink() || info.mtime >= olderThan) return false;
    await rm(path, { recursive: true, force: true });
    return true;
  }

  async listRenditionPromotionMarkers(): Promise<RenditionPromotionMarker[]> {
    const markers: RenditionPromotionMarker[] = [];
    for (const ownerId of await this.listOwnerDirectoryIds()) {
      const renditionRoot = join(this.ownerPath(ownerId), 'renditions');
      try {
        await this.assertRealDirectory(this.ownerPath(ownerId));
        await this.assertRealDirectory(renditionRoot);
      } catch (error) {
        if (this.isMissing(error)) continue;
        throw error;
      }
      const assets = await readdir(renditionRoot, { withFileTypes: true });
      for (const asset of assets) {
        if (!asset.isDirectory() || asset.isSymbolicLink() || !UUID_PATTERN.test(asset.name)) continue;
        const assetId = asset.name.toLowerCase();
        const assetPath = join(renditionRoot, asset.name);
        await this.assertRealDirectory(assetPath);
        const markerPath = join(assetPath, '.processing-attempt');
        let before;
        try {
          before = await lstat(markerPath);
        } catch (error) {
          if (this.isMissing(error)) continue;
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
        if (PROCESSING_ATTEMPT_PATTERN.test(value)) markers.push({ ownerId, assetId, value: value.toLowerCase() });
      }
    }
    return markers;
  }

  async deleteRenditionPromotionMarker(ownerId: string, assetId: string, expectedValue: string): Promise<void> {
    this.assertUuid(ownerId);
    this.assertUuid(assetId);
    if (!PROCESSING_ATTEMPT_PATTERN.test(expectedValue)) throw new Error('MEDIA_PROCESSING_ATTEMPT_INVALID');
    const assetPath = this.renditionAssetPath(ownerId, assetId);
    await this.assertRealDirectory(this.ownerPath(ownerId));
    await this.assertRealDirectory(join(this.ownerPath(ownerId), 'renditions'));
    await this.assertRealDirectory(assetPath);
    const markerPath = join(assetPath, '.processing-attempt');
    let before;
    try {
      before = await lstat(markerPath);
    } catch (error) {
      if (this.isMissing(error)) return;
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
    await rm(markerPath, { force: true });
  }

  async stagePart(
    ownerId: string,
    uploadId: string,
    partNumber: number,
    body: Readable,
    expectedBytes: number,
    expectedSha256: string,
  ): Promise<StagedMediaPart> {
    const finalPath = this.partPath(ownerId, uploadId, partNumber);
    await this.ensurePrivateDirectory(this.ownerPath(ownerId));
    await this.ensurePrivateDirectory(join(this.ownerPath(ownerId), 'uploads'));
    await this.ensurePrivateDirectory(this.uploadPath(ownerId, uploadId));
    await this.ensurePrivateDirectory(dirname(finalPath));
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
    const destination = this.partPath(ownerId, uploadId, partNumber);
    await this.ensurePrivateDirectory(this.ownerPath(ownerId));
    await this.ensurePrivateDirectory(join(this.ownerPath(ownerId), 'uploads'));
    await this.ensurePrivateDirectory(this.uploadPath(ownerId, uploadId));
    await this.ensurePrivateDirectory(dirname(destination));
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
      const path = this.partPath(ownerId, uploadId, part.partNumber);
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
      if (this.isMissing(error)) return false;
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
    const destination = this.assetPath(ownerId, assetId);
    await this.ensurePrivateDirectory(this.ownerPath(ownerId));
    await this.ensurePrivateDirectory(dirname(destination));
    await this.ensurePrivateDirectory(join(this.ownerPath(ownerId), 'uploads'));
    const sessionPath = this.uploadPath(ownerId, uploadId);
    await this.ensurePrivateDirectory(sessionPath);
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
          for await (const chunk of createReadStream(this.partPath(ownerId, uploadId, part.partNumber))) {
            const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            partBytes += bytes.byteLength;
            totalBytes += bytes.byteLength;
            if (totalBytes > expectedSizeBytes) throw new Error('MEDIA_UPLOAD_SIZE_MISMATCH');
            partHash.update(bytes);
            wholeHash.update(bytes);
            await this.writeAll(handle, bytes);
          }
        } catch (error) {
          if (this.isMissing(error)) throw new MediaStoragePartError(part.partNumber, 'missing');
          throw error;
        }
        if (partBytes !== part.sizeBytes || partHash.digest('hex') !== part.sha256) {
          throw new MediaStoragePartError(part.partNumber, 'corrupt');
        }
      }

      if (totalBytes !== expectedSizeBytes) throw new Error('MEDIA_UPLOAD_SIZE_MISMATCH');
      await handle.sync();
      await handle.close();
      await rm(destination, { force: true });
      await rename(temporaryPath, destination);
      return { storageKey, sizeBytes: totalBytes, sha256: wholeHash.digest('hex') };
    } catch (error) {
      await handle.close().catch(() => undefined);
      await rm(temporaryPath, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  async openAsset(ownerId: string, assetId: string, range?: { start: number; end: number }) {
    return createReadStream(this.assetPath(ownerId, assetId), range);
  }

  async assetSize(ownerId: string, assetId: string): Promise<number> {
    const info = await stat(this.assetPath(ownerId, assetId));
    if (!info.isFile()) throw new Error('MEDIA_ASSET_FILE_MISSING');
    return info.size;
  }

  async readAssetHeader(ownerId: string, assetId: string, maximumBytes = 12): Promise<Buffer> {
    const handle = await open(this.assetPath(ownerId, assetId), 'r');
    try {
      const buffer = Buffer.alloc(maximumBytes);
      const { bytesRead } = await handle.read(buffer, 0, maximumBytes, 0);
      return buffer.subarray(0, bytesRead);
    } finally {
      await handle.close();
    }
  }

  renditionStorageKey(ownerId: string, assetId: string, profile: MediaRenditionProfile): string {
    this.assertRenditionIds(ownerId, assetId, profile);
    return `${ownerId.toLowerCase()}/renditions/${assetId.toLowerCase()}/${profile}`;
  }

  async openRenditionFile(
    ownerId: string,
    assetId: string,
    profile: MediaRenditionProfile,
    fileName: string,
  ): Promise<{ stream: ReturnType<typeof createReadStream>; sizeBytes: number }> {
    const path = this.renditionFilePath(ownerId, assetId, profile, fileName);
    const directoryPaths = [
      this.root,
      this.ownerPath(ownerId),
      join(this.ownerPath(ownerId), 'renditions'),
      this.renditionAssetPath(ownerId, assetId),
      this.renditionProfilePath(ownerId, assetId, profile),
    ];
    for (const directoryPath of directoryPaths) await this.assertRealDirectory(directoryPath);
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

  async openThumbnailFile(ownerId: string, assetId: string): Promise<{ stream: ReturnType<typeof createReadStream>; sizeBytes: number }> {
    this.assertUuid(ownerId);
    this.assertUuid(assetId);
    const assetPath = this.renditionAssetPath(ownerId, assetId);
    const path = join(assetPath, 'thumbnail.jpg');
    for (const directoryPath of [
      this.root,
      this.ownerPath(ownerId),
      join(this.ownerPath(ownerId), 'renditions'),
      assetPath,
    ]) await this.assertRealDirectory(directoryPath);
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

  async readRenditionPlaylist(ownerId: string, assetId: string, profile: MediaRenditionProfile): Promise<string> {
    const opened = await this.openRenditionFile(ownerId, assetId, profile, 'index.m3u8');
    if (opened.sizeBytes < 1 || opened.sizeBytes > MAX_RENDITION_PLAYLIST_BYTES) {
      opened.stream.destroy();
      throw new Error('MEDIA_RENDITION_PLAYLIST_INVALID');
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const value of opened.stream) {
      const chunk = Buffer.isBuffer(value) ? value : Buffer.from(value);
      size += chunk.byteLength;
      if (size > MAX_RENDITION_PLAYLIST_BYTES) throw new Error('MEDIA_RENDITION_PLAYLIST_INVALID');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks, size).toString('utf8');
  }

  async deleteAsset(ownerId: string, assetId: string): Promise<void> {
    await rm(this.assetPath(ownerId, assetId), { force: true });
    await rm(this.renditionAssetPath(ownerId, assetId), { recursive: true, force: true });
  }

  async deleteUploadFiles(ownerId: string, uploadId: string, removePendingAssembly = false): Promise<void> {
    await rm(this.uploadPath(ownerId, uploadId), { recursive: true, force: true });
    if (removePendingAssembly) await rm(this.assetPath(ownerId, uploadId), { force: true });
  }

  async deletePart(ownerId: string, uploadId: string, partNumber: number): Promise<void> {
    await rm(this.partPath(ownerId, uploadId, partNumber), { force: true });
  }

  async deleteOwnerData(ownerId: string): Promise<void> {
    this.assertUuid(ownerId);
    await rm(this.ownerPath(ownerId), { recursive: true, force: true });
  }

  async listOwnerDirectoryIds(): Promise<string[]> {
    await this.ensurePrivateDirectory(this.root);
    const entries = await readdir(this.root, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory() && UUID_PATTERN.test(entry.name))
      .map((entry) => entry.name.toLowerCase());
  }

  async listUploadDirectoryIds(ownerId: string): Promise<string[]> {
    const uploadRoot = join(this.ownerPath(ownerId), 'uploads');
    try {
      const entries = await readdir(uploadRoot, { withFileTypes: true });
      return entries
        .filter((entry) => entry.isDirectory() && UUID_PATTERN.test(entry.name))
        .map((entry) => entry.name.toLowerCase());
    } catch (error) {
      if (this.isMissing(error)) return [];
      throw error;
    }
  }

  async listRenditionAssetIds(ownerId: string): Promise<string[]> {
    const renditionRoot = join(this.ownerPath(ownerId), 'renditions');
    try {
      const entries = await readdir(renditionRoot, { withFileTypes: true });
      return entries
        .filter((entry) => entry.isDirectory() && !entry.isSymbolicLink() && UUID_PATTERN.test(entry.name))
        .map((entry) => entry.name.toLowerCase());
    } catch (error) {
      if (this.isMissing(error)) return [];
      throw error;
    }
  }

  async deleteRenditionAsset(ownerId: string, assetId: string): Promise<void> {
    await rm(this.renditionAssetPath(ownerId, assetId), { recursive: true, force: true });
  }

  async deleteRenditionThumbnail(ownerId: string, assetId: string): Promise<void> {
    const assetPath = this.renditionAssetPath(ownerId, assetId);
    try {
      await this.assertRealDirectory(this.ownerPath(ownerId));
      await this.assertRealDirectory(join(this.ownerPath(ownerId), 'renditions'));
      await this.assertRealDirectory(assetPath);
    } catch (error) {
      if (this.isMissing(error)) return;
      throw error;
    }
    const path = join(assetPath, 'thumbnail.jpg');
    try {
      const info = await lstat(path);
      if (info.isFile() || info.isSymbolicLink()) await rm(path, { force: true });
    } catch (error) {
      if (!this.isMissing(error)) throw error;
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

  private async ensurePrivateDirectory(path: string): Promise<void> {
    await mkdir(path, { recursive: true, mode: 0o700 });
    const details = await lstat(path);
    if (!details.isDirectory() || details.isSymbolicLink()) throw new Error('MEDIA_STORAGE_DIRECTORY_INVALID');
    if (process.platform !== 'win32') await chmod(path, 0o700);
  }

  private ownerPath(ownerId: string): string {
    this.assertUuid(ownerId);
    return join(this.root, ownerId.toLowerCase());
  }

  private uploadPath(ownerId: string, uploadId: string): string {
    this.assertUuid(uploadId);
    return join(this.ownerPath(ownerId), 'uploads', uploadId.toLowerCase());
  }

  private partPath(ownerId: string, uploadId: string, partNumber: number): string {
    const maximumPartNumber = Math.ceil(MAX_MEDIA_ASSET_BYTES / MEDIA_UPLOAD_PART_BYTES) - 1;
    if (!Number.isSafeInteger(partNumber) || partNumber < 0 || partNumber > maximumPartNumber) {
      throw new Error('MEDIA_PART_NUMBER_INVALID');
    }
    return join(this.uploadPath(ownerId, uploadId), 'parts', `${partNumber}.part`);
  }

  private assetPath(ownerId: string, assetId: string): string {
    this.assertUuid(assetId);
    return join(this.ownerPath(ownerId), 'assets', `${assetId.toLowerCase()}.bin`);
  }

  private renditionAssetPath(ownerId: string, assetId: string): string {
    this.assertUuid(assetId);
    return join(this.ownerPath(ownerId), 'renditions', `${assetId.toLowerCase()}`);
  }

  private processingInputRoot(): string {
    return join(this.root, '.processing-input');
  }

  private processingRenditionsRoot(): string {
    return join(this.root, '.processing-renditions');
  }

  private renditionProfilePath(ownerId: string, assetId: string, profile: MediaRenditionProfile): string {
    this.assertRenditionIds(ownerId, assetId, profile);
    return join(this.renditionAssetPath(ownerId, assetId), profile);
  }

  private renditionFilePath(
    ownerId: string,
    assetId: string,
    profile: MediaRenditionProfile,
    fileName: string,
  ): string {
    if (!RENDITION_FILE_PATTERN.test(fileName)) throw new Error('MEDIA_RENDITION_FILE_INVALID');
    return join(this.renditionProfilePath(ownerId, assetId, profile), fileName);
  }

  private assertRenditionIds(ownerId: string, assetId: string, profile: MediaRenditionProfile): void {
    this.assertUuid(ownerId);
    this.assertUuid(assetId);
    if (!MEDIA_RENDITION_PROFILES.includes(profile)) throw new Error('MEDIA_RENDITION_PROFILE_INVALID');
  }

  private async assertRealDirectory(path: string): Promise<void> {
    const info = await lstat(path);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('MEDIA_RENDITION_DIRECTORY_INVALID');
  }

  private assertUuid(value: string): void {
    if (!UUID_PATTERN.test(value)) throw new Error('MEDIA_STORAGE_IDENTIFIER_INVALID');
  }

  private isMissing(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
  }
}
