import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { and, asc, count, desc, eq, gt, lte, ne, or } from 'drizzle-orm';
import {
  MAX_ACTIVE_MEDIA_UPLOADS,
  MAX_MEDIA_ASSET_BYTES,
  MAX_MEDIA_LIBRARY_BYTES,
  MAX_MEDIA_LIBRARY_ITEMS,
  MEDIA_UPLOAD_EXPIRY_HOURS,
  MEDIA_UPLOAD_PART_BYTES,
  type CreateMediaUploadInput,
  type CreateMediaUploadResponse,
  type MediaUploadPart,
  type MediaUploadSession,
  type MediaUploadSessionsResponse,
  type MediaAsset,
} from '../../../../packages/contracts/media-library.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { assertFeatureAvailable } from '../features/feature-availability.js';
import { mediaAssets, mediaUploadParts, mediaUploadSessions, users } from '../database/schema.js';
import { LocalMediaStorageService } from './local-media-storage.service.js';
import { readMediaStorageUsage } from './media-storage-usage.js';
import { mediaAssetView, type MediaUploadRow } from './media-upload.types.js';
import { reservePrivateMediaStorage } from '../media-storage/media-storage-quota.js';

const CREATE_UPLOADS_PER_HOUR = 30;

@Injectable()
export class MediaUploadSessionsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly storage: LocalMediaStorageService,
  ) {}

  async listUploads(userId: string): Promise<MediaUploadSessionsResponse> {
    const now = new Date();
    const rows = await this.database.db
      .select({
        id: mediaUploadSessions.id,
        clientUploadId: mediaUploadSessions.clientUploadId,
        ownerId: mediaUploadSessions.ownerId,
        fileName: mediaUploadSessions.fileName,
        fileSizeBytes: mediaUploadSessions.fileSizeBytes,
        partSizeBytes: mediaUploadSessions.partSizeBytes,
        partCount: mediaUploadSessions.partCount,
        completionState: mediaUploadSessions.completionState,
        completionError: mediaUploadSessions.completionError,
        expiresAt: mediaUploadSessions.expiresAt,
      })
      .from(mediaUploadSessions)
      .where(and(
        eq(mediaUploadSessions.ownerId, userId),
        or(gt(mediaUploadSessions.expiresAt, now), eq(mediaUploadSessions.completionState, 'processing')),
      ))
      .orderBy(desc(mediaUploadSessions.createdAt), desc(mediaUploadSessions.id))
      .limit(MAX_ACTIVE_MEDIA_UPLOADS);

    const uploads: MediaUploadSession[] = [];
    for (const row of rows) uploads.push(await this.toUpload(row));
    return { uploads };
  }

  async createUpload(userId: string, input: CreateMediaUploadInput): Promise<CreateMediaUploadResponse> {
    await this.rateLimiter.consumeShared('media-upload-create', userId, CREATE_UPLOADS_PER_HOUR, 60 * 60 * 1_000);
    if (input.fileSizeBytes > MAX_MEDIA_ASSET_BYTES) {
      throw new PayloadTooLargeException('This file exceeds the per-file upload limit.');
    }
    await this.storage.ensureReady();
    await this.removeExpiredUploads(userId);

    const result = await this.database.db.transaction(async (tx) => {
      const [user] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!user || user.deletedAt) throw new NotFoundException('Account not found.');

      const [asset] = await tx
        .select({
          id: mediaAssets.id,
          fileName: mediaAssets.fileName,
          fileSizeBytes: mediaAssets.fileSizeBytes,
          subtitleBytes: mediaAssets.subtitleBytes,
          sha256: mediaAssets.sha256,
          createdAt: mediaAssets.createdAt,
          deleteAt: mediaAssets.deleteAt,
        })
        .from(mediaAssets)
        .where(and(eq(mediaAssets.ownerId, userId), eq(mediaAssets.clientUploadId, input.clientUploadId)))
        .limit(1);
      if (asset) {
        if (asset.fileName !== input.fileName || asset.fileSizeBytes !== input.fileSizeBytes) {
          throw new ConflictException('This upload ID was already used for a different file.');
        }
        return { kind: 'asset' as const, item: mediaAssetView(asset) };
      }

      const [existing] = await tx
        .select({
          id: mediaUploadSessions.id,
          clientUploadId: mediaUploadSessions.clientUploadId,
          ownerId: mediaUploadSessions.ownerId,
          fileName: mediaUploadSessions.fileName,
          fileSizeBytes: mediaUploadSessions.fileSizeBytes,
          partSizeBytes: mediaUploadSessions.partSizeBytes,
          partCount: mediaUploadSessions.partCount,
          completionState: mediaUploadSessions.completionState,
          completionError: mediaUploadSessions.completionError,
          expiresAt: mediaUploadSessions.expiresAt,
        })
        .from(mediaUploadSessions)
        .where(and(
          eq(mediaUploadSessions.ownerId, userId),
          eq(mediaUploadSessions.clientUploadId, input.clientUploadId),
          or(
            gt(mediaUploadSessions.expiresAt, new Date()),
            eq(mediaUploadSessions.completionState, 'processing'),
          ),
        ))
        .limit(1);
      if (existing) {
        if (existing.fileName !== input.fileName || existing.fileSizeBytes !== input.fileSizeBytes) {
          throw new ConflictException('This upload ID was already used for a different file.');
        }
        return { kind: 'upload' as const, row: existing };
      }

      await assertFeatureAvailable(tx, 'media_uploads');

      const [assetsCount] = await tx
        .select({ value: count() })
        .from(mediaAssets)
        .where(eq(mediaAssets.ownerId, userId));
      const [activeCount] = await tx
        .select({ value: count() })
        .from(mediaUploadSessions)
        .where(and(
          eq(mediaUploadSessions.ownerId, userId),
          or(
            gt(mediaUploadSessions.expiresAt, new Date()),
            eq(mediaUploadSessions.completionState, 'processing'),
          ),
        ));
      if ((activeCount?.value ?? 0) >= MAX_ACTIVE_MEDIA_UPLOADS) {
        throw new ConflictException('You already have the maximum number of active uploads.');
      }
      if ((assetsCount?.value ?? 0) + (activeCount?.value ?? 0) >= MAX_MEDIA_LIBRARY_ITEMS) {
        throw new ConflictException('Your media library is full. Remove an item before uploading another.');
      }

      const usage = await readMediaStorageUsage(tx, userId);
      if (!Number.isSafeInteger(usage.usedBytes) || !Number.isSafeInteger(usage.reservedBytes) ||
        usage.usedBytes + usage.reservedBytes + input.fileSizeBytes > MAX_MEDIA_LIBRARY_BYTES) {
        throw new ConflictException('Your media storage limit would be exceeded.');
      }
      await reservePrivateMediaStorage(tx, { addedBytes: input.fileSizeBytes });

      const expiresAt = new Date(Date.now() + MEDIA_UPLOAD_EXPIRY_HOURS * 60 * 60 * 1_000);
      const [upload] = await tx
        .insert(mediaUploadSessions)
        .values({
          ownerId: userId,
          clientUploadId: input.clientUploadId,
          fileName: input.fileName,
          fileSizeBytes: input.fileSizeBytes,
          partSizeBytes: MEDIA_UPLOAD_PART_BYTES,
          partCount: Math.ceil(input.fileSizeBytes / MEDIA_UPLOAD_PART_BYTES),
          expiresAt,
        })
        .returning({
          id: mediaUploadSessions.id,
          clientUploadId: mediaUploadSessions.clientUploadId,
          ownerId: mediaUploadSessions.ownerId,
          fileName: mediaUploadSessions.fileName,
          fileSizeBytes: mediaUploadSessions.fileSizeBytes,
          partSizeBytes: mediaUploadSessions.partSizeBytes,
          partCount: mediaUploadSessions.partCount,
          completionState: mediaUploadSessions.completionState,
          completionError: mediaUploadSessions.completionError,
          expiresAt: mediaUploadSessions.expiresAt,
        });
      if (!upload) throw new InternalServerErrorException('Upload session could not be created.');
      return { kind: 'upload' as const, row: upload };
    });
    if (result.kind === 'asset') return { item: result.item } satisfies CreateMediaUploadResponse;
    return { upload: await this.toUpload(result.row) } satisfies CreateMediaUploadResponse;
  }

  async getUpload(userId: string, uploadId: string): Promise<{ upload: MediaUploadSession } | { item: MediaAsset }> {
    const item = await this.findAsset(userId, uploadId);
    if (item) return { item };
    return { upload: await this.toUpload(await this.findUpload(userId, uploadId, true)) };
  }

  async findAsset(userId: string, uploadId: string): Promise<MediaAsset | null> {
    const [asset] = await this.database.db
      .select({
        id: mediaAssets.id,
        fileName: mediaAssets.fileName,
        fileSizeBytes: mediaAssets.fileSizeBytes,
        subtitleBytes: mediaAssets.subtitleBytes,
        sha256: mediaAssets.sha256,
        createdAt: mediaAssets.createdAt,
        deleteAt: mediaAssets.deleteAt,
      })
      .from(mediaAssets)
      .where(and(eq(mediaAssets.ownerId, userId), eq(mediaAssets.id, uploadId)))
      .limit(1);
    return asset ? mediaAssetView(asset) : null;
  }

  async findUpload(userId: string, uploadId: string, keepProcessing = false): Promise<MediaUploadRow> {
    const [row] = await this.database.db
      .select({
        id: mediaUploadSessions.id,
        clientUploadId: mediaUploadSessions.clientUploadId,
        ownerId: mediaUploadSessions.ownerId,
        fileName: mediaUploadSessions.fileName,
        fileSizeBytes: mediaUploadSessions.fileSizeBytes,
        partSizeBytes: mediaUploadSessions.partSizeBytes,
        partCount: mediaUploadSessions.partCount,
        completionState: mediaUploadSessions.completionState,
        completionError: mediaUploadSessions.completionError,
        expiresAt: mediaUploadSessions.expiresAt,
      })
      .from(mediaUploadSessions)
      .where(and(
        eq(mediaUploadSessions.id, uploadId),
        eq(mediaUploadSessions.ownerId, userId),
        or(
          gt(mediaUploadSessions.expiresAt, new Date()),
          ...(keepProcessing ? [eq(mediaUploadSessions.completionState, 'processing')] : []),
        ),
      ))
      .limit(1);
    if (!row) throw new NotFoundException('Upload session not found.');
    return row;
  }

  async toUpload(row: MediaUploadRow): Promise<MediaUploadSession> {
    const parts = await this.database.db
      .select({
        partNumber: mediaUploadParts.partNumber,
        sizeBytes: mediaUploadParts.sizeBytes,
        sha256: mediaUploadParts.sha256,
      })
      .from(mediaUploadParts)
      .where(eq(mediaUploadParts.uploadSessionId, row.id))
      .orderBy(asc(mediaUploadParts.partNumber));
    const completedParts: MediaUploadPart[] = [];
    for (const part of parts) {
      const view = { partNumber: part.partNumber, sizeBytes: part.sizeBytes, sha256: part.sha256 };
      const expectedSize = Math.min(row.partSizeBytes, row.fileSizeBytes - part.partNumber * row.partSizeBytes);
      if (part.sizeBytes === expectedSize &&
        (row.completionState === 'processing' || await this.storage.hasPart(row.ownerId, row.id, view))) {
        completedParts.push(view);
      }
    }
    return {
      id: row.id,
      clientUploadId: row.clientUploadId,
      fileName: row.fileName,
      fileSizeBytes: row.fileSizeBytes,
      partSizeBytes: row.partSizeBytes,
      partCount: row.partCount,
      completionState: row.completionState,
      completionError: row.completionError,
      completedParts,
      expiresAt: row.expiresAt.toISOString(),
    };
  }

  private async removeExpiredUploads(userId: string): Promise<void> {
    const now = new Date();
    const expired = await this.database.db
      .select({ id: mediaUploadSessions.id })
      .from(mediaUploadSessions)
      .where(and(
        eq(mediaUploadSessions.ownerId, userId),
        lte(mediaUploadSessions.expiresAt, now),
        ne(mediaUploadSessions.completionState, 'processing'),
      ));
    for (const upload of expired) await this.storage.deleteUploadFiles(userId, upload.id, true);
    if (expired.length > 0) {
      await this.database.db
        .delete(mediaUploadSessions)
        .where(and(
          eq(mediaUploadSessions.ownerId, userId),
          lte(mediaUploadSessions.expiresAt, now),
          ne(mediaUploadSessions.completionState, 'processing'),
        ));
    }
  }
}
