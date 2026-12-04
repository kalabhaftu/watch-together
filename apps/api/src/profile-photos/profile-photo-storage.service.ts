import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { chmod, link, lstat, mkdir, readFile, readdir, rm, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Injectable } from '@nestjs/common';
import { pipeline } from 'node:stream/promises';
import { Transform, type Readable } from 'node:stream';
import { MAX_PROFILE_PHOTO_BYTES } from '../../../../packages/contracts/profile-photos.js';
import { ProfilePhotoPngError, isProfilePhotoSizeAllowed, validateProfilePhotoPng } from './profile-photo-png.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class ProfilePhotoTooLargeError extends Error {
  constructor() {
    super('PROFILE_PHOTO_TOO_LARGE');
  }
}

export type StagedProfilePhoto = {
  photoId: string;
  storageKey: string;
  stagingName: string;
  sizeBytes: number;
  sha256: string;
};

@Injectable()
export class ProfilePhotoStorageService {
  private readonly root = resolve(process.env.MEDIA_STORAGE_PATH || join(process.cwd(), '.data', 'media'));

  async stage(ownerId: string, body: Readable): Promise<StagedProfilePhoto> {
    this.assertUuid(ownerId);
    const photoId = randomUUID();
    const directory = this.photoDirectory(ownerId);
    const stagingDirectory = join(directory, '.staging');
    await this.ensureOwnerDirectories(ownerId);
    await this.ensurePrivateDirectory(stagingDirectory);

    const temporaryName = `${photoId}.${randomUUID()}.tmp`;
    const temporaryPath = join(stagingDirectory, temporaryName);
    const hash = createHash('sha256');
    let sizeBytes = 0;
    const bounded = new Transform({
      transform(chunk: Buffer | string, _encoding, callback) {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        sizeBytes += bytes.byteLength;
        if (sizeBytes > MAX_PROFILE_PHOTO_BYTES) {
          callback(new ProfilePhotoTooLargeError());
          return;
        }
        hash.update(bytes);
        callback(null, bytes);
      },
    });

    try {
      await pipeline(body, bounded, createWriteStream(temporaryPath, { flags: 'wx', mode: 0o600 }));
      if (!isProfilePhotoSizeAllowed(sizeBytes)) throw new ProfilePhotoPngError();
      validateProfilePhotoPng(await readFile(temporaryPath));
      return {
        photoId,
        storageKey: this.storageKey(ownerId, photoId),
        stagingName: temporaryName,
        sizeBytes,
        sha256: hash.digest('hex'),
      };
    } catch (error) {
      await rm(temporaryPath, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  async publish(ownerId: string, staged: StagedProfilePhoto): Promise<void> {
    await this.ensureOwnerDirectories(ownerId);
    if (!/^[0-9a-f-]{36}\.[0-9a-f-]{36}\.tmp$/i.test(staged.stagingName) ||
      !staged.stagingName.startsWith(`${staged.photoId}.`)) {
      throw new Error('PROFILE_PHOTO_STAGING_KEY_INVALID');
    }
    const stagingPath = join(this.photoDirectory(ownerId), '.staging', staged.stagingName);
    const finalPath = this.pathFromStorageKey(ownerId, staged.storageKey);
    await link(stagingPath, finalPath);
    await unlink(stagingPath);
  }

  async discard(ownerId: string, staged: StagedProfilePhoto): Promise<void> {
    await this.ensureOwnerDirectories(ownerId);
    const stagingNameValid = /^[0-9a-f-]{36}\.[0-9a-f-]{36}\.tmp$/i.test(staged.stagingName) &&
      staged.stagingName.startsWith(`${staged.photoId}.`);
    if (stagingNameValid) await rm(join(this.photoDirectory(ownerId), '.staging', staged.stagingName), { force: true });
    await rm(this.pathFromStorageKey(ownerId, staged.storageKey), { force: true });
  }

  async open(ownerId: string, storageKey: string, expectedSizeBytes: number): Promise<Readable> {
    await this.ensureOwnerDirectories(ownerId);
    const path = this.pathFromStorageKey(ownerId, storageKey);
    const file = await lstat(path);
    if (!file.isFile() || file.isSymbolicLink() || file.size !== expectedSizeBytes) {
      throw new Error('PROFILE_PHOTO_FILE_INVALID');
    }
    return createReadStream(path);
  }

  async delete(ownerId: string, storageKey: string): Promise<void> {
    await this.ensureOwnerDirectories(ownerId);
    await rm(this.pathFromStorageKey(ownerId, storageKey), { force: true });
  }

  async removeOrphans(ownerId: string, referencedStorageKey: string | null, olderThan: Date): Promise<void> {
    this.assertUuid(ownerId);
    await this.ensureOwnerDirectories(ownerId);
    const directory = this.photoDirectory(ownerId);
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (this.isMissing(error)) return;
      throw error;
    }

    for (const entry of entries) {
      if (!entry.isFile() || entry.isSymbolicLink()) continue;
      const finalMatch = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.png$/i.exec(entry.name);
      const temporaryMatch = /^[0-9a-f-]{36}\.[0-9a-f-]{36}\.tmp$/i.test(entry.name);
      if (!finalMatch && !temporaryMatch) continue;
      const path = join(directory, entry.name);
      const details = await lstat(path);
      if (!details.isFile() || details.isSymbolicLink() || details.mtime > olderThan) continue;
      const storageKey = finalMatch ? this.storageKey(ownerId, finalMatch[1]!) : null;
      if (storageKey && storageKey === referencedStorageKey) continue;
      await rm(path, { force: true });
    }
    await this.removeStaleStagingFiles(ownerId, olderThan);
  }

  async listOwnerIds(): Promise<string[]> {
    await this.ensurePrivateDirectory(this.root);
    const entries = await readdir(this.root, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory() && UUID_PATTERN.test(entry.name))
      .map((entry) => entry.name.toLowerCase());
  }

  storageKey(ownerId: string, photoId: string): string {
    this.assertUuid(ownerId);
    this.assertUuid(photoId);
    return `${ownerId.toLowerCase()}/profile-photos/${photoId.toLowerCase()}.png`;
  }

  private async ensurePrivateDirectory(path: string): Promise<void> {
    await mkdir(path, { recursive: true, mode: 0o700 });
    const details = await lstat(path);
    if (!details.isDirectory() || details.isSymbolicLink()) throw new Error('PROFILE_PHOTO_DIRECTORY_INVALID');
    if (process.platform !== 'win32') await chmod(path, 0o700);
  }

  private photoDirectory(ownerId: string): string {
    this.assertUuid(ownerId);
    return join(this.root, ownerId.toLowerCase(), 'profile-photos');
  }

  private async ensureOwnerDirectories(ownerId: string): Promise<void> {
    this.assertUuid(ownerId);
    await this.ensurePrivateDirectory(this.root);
    await this.ensurePrivateDirectory(join(this.root, ownerId.toLowerCase()));
    await this.ensurePrivateDirectory(this.photoDirectory(ownerId));
  }

  private async removeStaleStagingFiles(ownerId: string, olderThan: Date): Promise<void> {
    const directory = join(this.photoDirectory(ownerId), '.staging');
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (this.isMissing(error)) return;
      throw error;
    }
    for (const entry of entries) {
      if (!entry.isFile() || entry.isSymbolicLink() || !/^[0-9a-f-]{36}\.[0-9a-f-]{36}\.tmp$/i.test(entry.name)) continue;
      const path = join(directory, entry.name);
      const details = await lstat(path);
      if (details.isFile() && !details.isSymbolicLink() && details.mtime <= olderThan) {
        await rm(path, { force: true });
      }
    }
  }

  private pathFromStorageKey(ownerId: string, storageKey: string): string {
    const match = /^([0-9a-f-]{36})\/profile-photos\/([0-9a-f-]{36})\.png$/i.exec(storageKey);
    if (!match || !UUID_PATTERN.test(match[1]!) || !UUID_PATTERN.test(match[2]!) ||
      match[1]!.toLowerCase() !== ownerId.toLowerCase()) {
      throw new Error('PROFILE_PHOTO_STORAGE_KEY_INVALID');
    }
    return join(this.photoDirectory(match[1]!), `${match[2]!.toLowerCase()}.png`);
  }

  private assertUuid(value: string): void {
    if (!UUID_PATTERN.test(value)) throw new Error('PROFILE_PHOTO_IDENTIFIER_INVALID');
  }

  private isMissing(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
  }
}
