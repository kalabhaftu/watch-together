import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { chmod, lstat, mkdir, open, readdir, rename, rm, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { Injectable } from '@nestjs/common';
import { pipeline } from 'node:stream/promises';
import { Transform, type Readable } from 'node:stream';
import { MAX_MEDIA_ASSET_BYTES, MEDIA_UPLOAD_PART_BYTES } from '../../../../packages/contracts/media-library.js';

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

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

  async deleteAsset(ownerId: string, assetId: string): Promise<void> {
    await rm(this.assetPath(ownerId, assetId), { force: true });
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

  private assertUuid(value: string): void {
    if (!UUID_PATTERN.test(value)) throw new Error('MEDIA_STORAGE_IDENTIFIER_INVALID');
  }

  private isMissing(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
  }
}
