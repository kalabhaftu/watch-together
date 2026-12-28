import { Readable } from 'node:stream';
import {
  MAX_MEDIA_RENDITION_OUTPUT_BYTES,
  MAX_MEDIA_THUMBNAIL_BYTES,
  type MediaRenditionProfile,
} from '../../../../packages/contracts/media-processing.js';
import {
  mediaRenditionObjectKey,
  mediaThumbnailObjectKey,
} from '../../../../packages/contracts/media-rendition-object-storage.js';
import { S3ObjectStore } from '../object-storage/s3-object-store.js';
import { isHlsPlaylist, parseHlsFileName } from './hls-file-policy.js';
import { MAX_MEDIA_RENDITION_PLAYLIST_BYTES } from './media-storage-paths.js';

export type MediaDerivedObject = { stream: Readable; sizeBytes: number };

/** Reads immutable, attempt-scoped objects after the caller has authorized the asset. */
export class MediaRenditionObjectStorage {
  private readonly store = S3ObjectStore.fromEnvironment();

  get enabled(): boolean { return this.store !== null; }

  async openRenditionFile(
    ownerId: string,
    assetId: string,
    attemptId: string,
    profile: MediaRenditionProfile,
    fileName: string,
    maximumBytes: number,
  ): Promise<MediaDerivedObject> {
    const file = parseHlsFileName(fileName);
    if (!file) throw new Error('MEDIA_RENDITION_FILE_INVALID');
    const limit = isHlsPlaylist(file) ? Math.min(maximumBytes, MAX_MEDIA_RENDITION_PLAYLIST_BYTES) : maximumBytes;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_MEDIA_RENDITION_OUTPUT_BYTES) {
      throw new Error('MEDIA_RENDITION_FILE_SIZE_INVALID');
    }
    return this.open(mediaRenditionObjectKey(ownerId, assetId, attemptId, profile, fileName), limit);
  }

  async openThumbnailFile(ownerId: string, assetId: string, attemptId: string): Promise<MediaDerivedObject> {
    return this.open(mediaThumbnailObjectKey(ownerId, assetId, attemptId), MAX_MEDIA_THUMBNAIL_BYTES);
  }

  async readRenditionPlaylist(
    ownerId: string,
    assetId: string,
    attemptId: string,
    profile: MediaRenditionProfile,
    fileName: string,
    maximumBytes: number,
  ): Promise<string> {
    const file = parseHlsFileName(fileName);
    if (!file || !isHlsPlaylist(file)) throw new Error('MEDIA_RENDITION_PLAYLIST_INVALID');
    const opened = await this.openRenditionFile(ownerId, assetId, attemptId, profile, fileName, maximumBytes);
    const chunks: Buffer[] = [];
    for await (const chunk of opened.stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    return Buffer.concat(chunks, opened.sizeBytes).toString('utf8');
  }

  private async open(key: string, limit: number): Promise<MediaDerivedObject> {
    if (!this.store) throw new Error('MEDIA_OBJECT_STORAGE_DISABLED');
    const object = await this.store.open(key);
    if (object.size < 1 || object.size > limit) {
      object.stream.destroy();
      throw new Error('MEDIA_RENDITION_FILE_SIZE_INVALID');
    }
    // Enforce the advertised size on the body as well as on the response header.
    async function* verified(): AsyncGenerator<Buffer> {
      let bytes = 0;
      try {
        for await (const value of object.stream) {
          const chunk = Buffer.isBuffer(value) ? value : Buffer.from(value);
          bytes += chunk.byteLength;
          if (bytes > object.size) throw new Error('MEDIA_RENDITION_FILE_SIZE_INVALID');
          yield chunk;
        }
        if (bytes !== object.size) throw new Error('MEDIA_RENDITION_FILE_SIZE_INVALID');
      } finally {
        object.stream.destroy();
      }
    }
    const stream = Readable.from(verified());
    // The caller can reject a file before reading it, so the generator may never start.
    stream.once('close', () => object.stream.destroy());
    return { stream, sizeBytes: object.size };
  }
}
