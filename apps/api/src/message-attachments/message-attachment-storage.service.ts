import { constants, createWriteStream } from 'node:fs';
import {
  link,
  lstat,
  open,
  readdir,
  rm,
  unlink,
  type FileHandle,
} from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { pipeline } from 'node:stream/promises';
import { Transform, type Readable } from 'node:stream';
import {
  MAX_MESSAGE_ATTACHMENT_BYTES,
  isMessageAttachmentId,
  type MessageAttachmentMediaType,
} from '../../../../packages/contracts/message-attachments.js';
import {
  assertMessageAttachmentId,
  ensureMessageAttachmentDirectories,
  getMessageAttachmentPath,
  getMessageAttachmentStagingPath,
  getMessageAttachmentStagingRoot,
  getMessageAttachmentsRoot,
  isValidMessageAttachmentStagingName,
} from './message-attachment-storage-paths.js';
import { MessageAttachmentObjectStorage } from './message-attachment-object-storage.js';

const SHA256_PATTERN = /^[0-9a-f]{64}$/;

export class MessageAttachmentTooLargeError extends Error {
  constructor() {
    super('MESSAGE_ATTACHMENT_TOO_LARGE');
  }
}

export class MessageAttachmentSizeMismatchError extends Error {
  constructor() {
    super('MESSAGE_ATTACHMENT_SIZE_MISMATCH');
  }
}

export type StagedMessageAttachment = {
  attachmentId: string;
  stagingName: string;
  sizeBytes: number;
  sha256: string;
  mediaType: MessageAttachmentMediaType;
};

export type MessageAttachmentStorageEntry = {
  attachmentId: string;
  kind: 'stored' | 'staging';
  fileName: string;
  sizeBytes: number;
  modifiedAt: Date;
};

@Injectable()
export class MessageAttachmentStorageService {
  private readonly objects = new MessageAttachmentObjectStorage();

  async stage(
    attachmentId: string,
    body: Readable,
    expectedSizeBytes: number,
  ): Promise<StagedMessageAttachment> {
    assertMessageAttachmentId(attachmentId);
    this.assertExpectedSize(expectedSizeBytes);
    const normalizedId = attachmentId.toLowerCase();
    const stagingName = `${normalizedId}.${randomUUID()}.tmp`;
    const stagingPath = getMessageAttachmentStagingPath(normalizedId, stagingName);
    await ensureMessageAttachmentDirectories();

    const hash = createHash('sha256');
    let sizeBytes = 0;
    let signature = Buffer.alloc(0);
    const bounded = new Transform({
      transform(chunk: Buffer | string, _encoding, callback) {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        sizeBytes += bytes.byteLength;
        if (sizeBytes > MAX_MESSAGE_ATTACHMENT_BYTES) {
          callback(new MessageAttachmentTooLargeError());
          return;
        }
        hash.update(bytes);
        if (signature.byteLength < 12) {
          signature = Buffer.concat([signature, bytes.subarray(0, 12 - signature.byteLength)]);
        }
        callback(null, bytes);
      },
    });

    try {
      await pipeline(body, bounded, createWriteStream(stagingPath, { flags: 'wx', mode: 0o600 }));
      if (sizeBytes !== expectedSizeBytes) throw new MessageAttachmentSizeMismatchError();
      return {
        attachmentId: normalizedId,
        stagingName,
        sizeBytes,
        sha256: hash.digest('hex'),
        mediaType: sniffMessageAttachmentMediaType(signature),
      };
    } catch (error) {
      await rm(stagingPath, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  async publish(staged: StagedMessageAttachment): Promise<void> {
    this.assertStagedAttachment(staged);
    await ensureMessageAttachmentDirectories();
    const stagingPath = getMessageAttachmentStagingPath(staged.attachmentId, staged.stagingName);
    const finalPath = getMessageAttachmentPath(staged.attachmentId);
    const stagedFile = await lstat(stagingPath);
    if (!stagedFile.isFile() || stagedFile.isSymbolicLink() || stagedFile.size !== staged.sizeBytes) {
      throw new Error('MESSAGE_ATTACHMENT_STAGING_FILE_INVALID');
    }

    if (this.objects.enabled) {
      // Open with the same identity checks as a local download before streaming the staged file.
      const stream = await this.openLocalFile(stagingPath, staged.sizeBytes, stagedFile);
      try {
        await this.objects.publish(staged.attachmentId, stream, staged.sizeBytes, staged.sha256);
      } finally {
        stream.destroy();
      }
      await unlink(stagingPath);
      return;
    }

    // Hard-linking is atomic and refuses to replace an existing attachment ID.
    await link(stagingPath, finalPath);
    await unlink(stagingPath);
  }

  async open(attachmentId: string, expectedSizeBytes: number): Promise<Readable> {
    assertMessageAttachmentId(attachmentId);
    this.assertExpectedSize(expectedSizeBytes);
    await ensureMessageAttachmentDirectories();
    const path = getMessageAttachmentPath(attachmentId);
    let beforeOpen;
    try {
      beforeOpen = await lstat(path);
    } catch (error) {
      // Existing local attachments remain readable after enabling S3.
      if (this.objects.enabled && isMissingFile(error)) return this.objects.open(attachmentId, expectedSizeBytes);
      throw error;
    }
    if (!beforeOpen.isFile() || beforeOpen.isSymbolicLink() || beforeOpen.size !== expectedSizeBytes) {
      throw new Error('MESSAGE_ATTACHMENT_FILE_INVALID');
    }

    return this.openLocalFile(path, expectedSizeBytes, beforeOpen);
  }

  private async openLocalFile(path: string, expectedSizeBytes: number, beforeOpen: import('node:fs').Stats): Promise<Readable> {
    const flags = constants.O_RDONLY |
      (process.platform !== 'win32' && typeof constants.O_NOFOLLOW === 'number' ? constants.O_NOFOLLOW : 0);
    let handle: FileHandle | undefined;
    try {
      handle = await open(path, flags);
      const openedFile = await handle.stat();
      const currentPath = await lstat(path);
      if (!openedFile.isFile() || openedFile.size !== expectedSizeBytes ||
        !currentPath.isFile() || currentPath.isSymbolicLink() ||
        openedFile.dev !== beforeOpen.dev || openedFile.ino !== beforeOpen.ino ||
        currentPath.dev !== openedFile.dev || currentPath.ino !== openedFile.ino) {
        throw new Error('MESSAGE_ATTACHMENT_FILE_INVALID');
      }
      const stream = handle.createReadStream({ autoClose: true });
      handle = undefined;
      return stream;
    } finally {
      await handle?.close().catch(() => undefined);
    }
  }

  async remove(attachmentId: string): Promise<void> {
    await this.removeStored(attachmentId);
    await this.removeStagingForAttachment(attachmentId.toLowerCase());
  }

  async removeStored(attachmentId: string): Promise<void> {
    assertMessageAttachmentId(attachmentId);
    await ensureMessageAttachmentDirectories();
    const normalizedId = attachmentId.toLowerCase();
    // A failed remote removal must leave the record eligible for retry.
    await this.objects.remove(normalizedId);
    await rm(getMessageAttachmentPath(normalizedId), { force: true });
  }

  async removeStaging(attachmentId: string, stagingName: string): Promise<void> {
    assertMessageAttachmentId(attachmentId);
    if (!isValidMessageAttachmentStagingName(attachmentId, stagingName)) {
      throw new Error('MESSAGE_ATTACHMENT_STAGING_NAME_INVALID');
    }
    await ensureMessageAttachmentDirectories();
    await rm(getMessageAttachmentStagingPath(attachmentId, stagingName), { force: true });
  }

  async listFiles(): Promise<MessageAttachmentStorageEntry[]> {
    await ensureMessageAttachmentDirectories();
    const entries: MessageAttachmentStorageEntry[] = [];
    for (const entry of await readdir(getMessageAttachmentsRoot(), { withFileTypes: true })) {
      if (entry.name === '.staging') continue;
      const match = /^([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.bin$/i.exec(entry.name);
      if (!match || !entry.isFile() || entry.isSymbolicLink()) continue;
      const path = getMessageAttachmentPath(match[1]!);
      const file = await lstat(path);
      if (!file.isFile() || file.isSymbolicLink()) continue;
      entries.push({
        attachmentId: match[1]!.toLowerCase(),
        kind: 'stored',
        fileName: entry.name,
        sizeBytes: file.size,
        modifiedAt: file.mtime,
      });
    }

    for (const entry of await readdir(getMessageAttachmentStagingRoot(), { withFileTypes: true })) {
      const match = /^([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.tmp$/i.exec(entry.name);
      if (!match || !entry.isFile() || entry.isSymbolicLink()) continue;
      const path = getMessageAttachmentStagingPath(match[1]!, entry.name);
      const file = await lstat(path);
      if (!file.isFile() || file.isSymbolicLink()) continue;
      entries.push({
        attachmentId: match[1]!.toLowerCase(),
        kind: 'staging',
        fileName: entry.name,
        sizeBytes: file.size,
        modifiedAt: file.mtime,
      });
    }
    return [...entries, ...await this.objects.list()];
  }

  private async removeStagingForAttachment(attachmentId: string): Promise<void> {
    for (const entry of await readdir(getMessageAttachmentStagingRoot(), { withFileTypes: true })) {
      if (!entry.isFile() || entry.isSymbolicLink() ||
        !isValidMessageAttachmentStagingName(attachmentId, entry.name)) continue;
      await rm(getMessageAttachmentStagingPath(attachmentId, entry.name), { force: true });
    }
  }

  private assertExpectedSize(expectedSizeBytes: number): void {
    if (!Number.isSafeInteger(expectedSizeBytes) || expectedSizeBytes < 1 ||
      expectedSizeBytes > MAX_MESSAGE_ATTACHMENT_BYTES) {
      throw new Error('MESSAGE_ATTACHMENT_SIZE_INVALID');
    }
  }

  private assertStagedAttachment(staged: StagedMessageAttachment): void {
    assertMessageAttachmentId(staged.attachmentId);
    if (!isValidMessageAttachmentStagingName(staged.attachmentId, staged.stagingName) ||
      !Number.isSafeInteger(staged.sizeBytes) || staged.sizeBytes < 1 ||
      staged.sizeBytes > MAX_MESSAGE_ATTACHMENT_BYTES || !SHA256_PATTERN.test(staged.sha256)) {
      throw new Error('MESSAGE_ATTACHMENT_STAGING_METADATA_INVALID');
    }
  }
}

function isMissingFile(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
}

function sniffMessageAttachmentMediaType(signature: Buffer): MessageAttachmentMediaType {
  if (signature.length >= 8 && signature.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (signature.length >= 3 && signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff) {
    return 'image/jpeg';
  }
  if (signature.length >= 6) {
    const header = signature.toString('ascii', 0, 6);
    if (header === 'GIF87a' || header === 'GIF89a') return 'image/gif';
  }
  if (signature.length >= 12 && signature.toString('ascii', 0, 4) === 'RIFF' &&
    signature.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return 'application/octet-stream';
}
