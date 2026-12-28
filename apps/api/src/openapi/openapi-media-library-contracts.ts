import {
  MAX_ACTIVE_MEDIA_UPLOADS, MAX_MEDIA_ASSET_BYTES, MAX_MEDIA_ASSET_SUBTITLE_BYTES, MAX_MEDIA_LIBRARY_ITEMS,
  MAX_SHARED_SUBTITLE_BYTES, MAX_SHARED_SUBTITLES_PER_ASSET, MEDIA_UPLOAD_PART_BYTES,
} from '../../../../packages/contracts/media-library.js';
import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';

function object(properties: Record<string, ApiSchema>, required = Object.keys(properties)): ApiSchema {
  return { type: 'object', properties, required, additionalProperties: false };
}

const uuid: ApiSchema = { type: 'string', format: 'uuid' };
const timestamp: ApiSchema = { type: 'string', format: 'date-time' };
const deletionSchedule = object({ deleteAt: { ...timestamp, nullable: true } });
const sha256: ApiSchema = { type: 'string', pattern: '^[0-9a-f]{64}$' };
const fileName: ApiSchema = {
  type: 'string', minLength: 1, maxLength: 180,
  description: 'A filename without path separators or control characters, ending in MP4, M4V, MOV, WebM or MKV.',
};
const fileSize: ApiSchema = { type: 'integer', minimum: 1, maximum: MAX_MEDIA_ASSET_BYTES };
const binary: ApiSchema = { type: 'string', format: 'binary' };
const part = object({
  partNumber: { type: 'integer', minimum: 0, maximum: Math.ceil(MAX_MEDIA_ASSET_BYTES / MEDIA_UPLOAD_PART_BYTES) - 1 },
  sizeBytes: { type: 'integer', minimum: 1, maximum: MEDIA_UPLOAD_PART_BYTES },
  sha256,
});
const asset = object({
  id: uuid, fileName, fileSizeBytes: fileSize,
  subtitleBytes: { type: 'integer', minimum: 0, maximum: MAX_MEDIA_ASSET_SUBTITLE_BYTES },
  thumbnailAvailable: { type: 'boolean' }, sha256, createdAt: timestamp, deleteAt: { ...timestamp, nullable: true },
});
const upload = object({
  id: uuid, clientUploadId: uuid, fileName, fileSizeBytes: fileSize,
  partSizeBytes: { type: 'integer', enum: [MEDIA_UPLOAD_PART_BYTES] },
  partCount: { type: 'integer', minimum: 1, maximum: Math.ceil(MAX_MEDIA_ASSET_BYTES / MEDIA_UPLOAD_PART_BYTES) },
  completedParts: { type: 'array', maxItems: Math.ceil(MAX_MEDIA_ASSET_BYTES / MEDIA_UPLOAD_PART_BYTES), items: part },
  expiresAt: timestamp,
  completionState: { type: 'string', enum: ['uploading', 'processing', 'failed'] },
  completionError: { type: 'string', nullable: true, enum: ['part_missing', 'invalid_container', 'storage_error', null] },
});
const uploadOrAsset = { oneOf: [object({ upload }), object({ item: asset })] };
const deleted = object({ deleted: { type: 'boolean', enum: [true] } });
const track = object({
  id: uuid,
  language: { type: 'string', maxLength: 35, pattern: '^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,4}$' },
  label: { type: 'string', minLength: 1, maxLength: 64 },
  sizeBytes: { type: 'integer', minimum: 1, maximum: MAX_SHARED_SUBTITLE_BYTES },
  createdAt: timestamp,
});
const rangeHeaders = [
  { name: 'Range', schema: { type: 'string' }, description: 'A single byte range.' },
  { name: 'If-Range', schema: { type: 'string' }, description: 'An ETag or HTTP date used to validate the range.' },
];
const mediaRange = { response: binary, supportsByteRanges: true, headers: rangeHeaders };

export const mediaLibraryContracts: Record<string, OperationContract> = {
  'MediaLibraryController.list': {
    response: object({ items: { type: 'array', maxItems: MAX_MEDIA_LIBRARY_ITEMS, items: asset } }),
  },
  'MediaLibraryController.createUpload': {
    body: object({ clientUploadId: uuid, fileName, fileSizeBytes: fileSize, expectedAccountId: uuid },
      ['clientUploadId', 'fileName', 'fileSizeBytes']),
    response: uploadOrAsset,
    description: 'Creates or resumes an upload. A previously completed matching upload returns its asset.',
  },
  'MediaLibraryController.listUploads': {
    response: object({ uploads: { type: 'array', maxItems: MAX_ACTIVE_MEDIA_UPLOADS, items: upload } }),
  },
  'MediaLibraryController.getUpload': { response: uploadOrAsset },
  'MediaLibraryController.uploadPart': {
    bodyMediaType: 'application/octet-stream', body: binary, response: part,
    headers: [{ name: 'x-part-sha256', schema: sha256, required: true }],
    description: 'Uploads a numbered part with its lowercase SHA-256 checksum. The body must match the exact expected part size.',
  },
  'MediaLibraryController.completeUpload': {
    noBody: true,
    response: uploadOrAsset,
    description: 'Requests asynchronous completion or returns the already completed asset.',
  },
  'MediaLibraryController.cancelUpload': {
    noBody: true,
    response: object({ cancelled: { type: 'boolean', enum: [true] } }),
  },
  'MediaLibraryController.remove': { noBody: true, response: deleted },
  'MediaDeletionScheduleController.update': {
    body: deletionSchedule, response: deletionSchedule,
    description: 'Schedules owner-authorized deletion 1 minute to 365 days ahead, or cancels it with null. A claimed deletion cannot be cancelled.',
  },
  'MediaContentController.download': { ...mediaRange, responseMediaType: 'application/octet-stream' },
  'MediaDownloadUrlController.issue': {
    noBody: true,
    response: { oneOf: [
      object({ kind: { type: 'string', enum: ['proxy'] } }),
      object({ kind: { type: 'string', enum: ['signed'] }, url: { type: 'string', format: 'uri' }, expiresAt: timestamp }),
    ] },
    description: 'Owner-only download. Eligible S3 originals receive a 60-second attachment URL. Local originals and S3 session credentials use the authenticated content endpoint. Treat signed URLs as secrets.',
  },
  'MediaContentController.playback': { ...mediaRange, responseMediaType: ['video/mp4', 'video/webm'] },
  'MediaContentController.thumbnail': { response: binary, responseMediaType: 'image/jpeg' },
  'MediaContentController.hlsMaster': { response: { type: 'string' }, responseMediaType: 'application/vnd.apple.mpegurl' },
  'MediaContentController.hlsFile': {
    response: binary, responseMediaType: ['application/vnd.apple.mpegurl', 'audio/mp4', 'video/mp4'],
    description: 'Returns a validated rendition playlist or a binary audio/video initialization or media segment.',
  },
  'MediaSubtitlesController.list': {
    response: object({ items: { type: 'array', maxItems: MAX_SHARED_SUBTITLES_PER_ASSET, items: track } }),
  },
  'MediaSubtitlesController.create': {
    body: object({
      language: trackLanguage(),
      label: { type: 'string', minLength: 1, maxLength: 64 },
      content: { type: 'string', minLength: 1, maxLength: MAX_SHARED_SUBTITLE_BYTES,
        description: 'Text-only WebVTT content within the per-track UTF-8 byte limit.' },
    }),
    response: object({ item: track }),
  },
  'MediaSubtitlesController.content': { response: { type: 'string' }, responseMediaType: 'text/vtt' },
  'MediaSubtitlesController.remove': { response: deleted },
  'MediaSubtitleImportController.import': {
    body: object({
      fileId: { type: 'integer', minimum: 1, maximum: 2147483647 },
      token: { type: 'string', maxLength: 256, pattern: '^[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]{43}$', writeOnly: true },
    }),
    response: object({ item: track }),
    description: 'Imports an eligible subtitle using the selection token returned by subtitle search.',
  },
};

function trackLanguage(): ApiSchema {
  return { type: 'string', maxLength: 35, pattern: '^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,4}$' };
}
