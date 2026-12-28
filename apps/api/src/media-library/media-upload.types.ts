import type { MediaAsset } from '../../../../packages/contracts/media-library.js';
import type { ApplicationDatabase } from '../database/database.service.js';

export type MediaUploadRow = {
  id: string;
  clientUploadId: string;
  ownerId: string;
  fileName: string;
  fileSizeBytes: number;
  partSizeBytes: number;
  partCount: number;
  completionState: 'uploading' | 'processing' | 'failed';
  completionError: 'part_missing' | 'invalid_container' | 'storage_error' | null;
  expiresAt: Date;
};

export type MediaLibraryTransaction = Parameters<Parameters<ApplicationDatabase['transaction']>[0]>[0];

export function mediaAssetView(row: {
  id: string;
  fileName: string;
  fileSizeBytes: number;
  subtitleBytes: number;
  sha256: string;
  createdAt: Date;
  deleteAt: Date | null;
}): MediaAsset {
  return {
    id: row.id,
    fileName: row.fileName,
    fileSizeBytes: row.fileSizeBytes,
    subtitleBytes: row.subtitleBytes,
    thumbnailAvailable: false,
    sha256: row.sha256,
    createdAt: row.createdAt.toISOString(),
    deleteAt: row.deleteAt?.toISOString() ?? null,
  };
}
