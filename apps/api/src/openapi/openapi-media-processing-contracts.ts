import {
  MAX_MEDIA_AUDIO_TRACKS,
  MAX_MEDIA_RENDITION_OUTPUT_BYTES,
  MAX_MEDIA_THUMBNAIL_BYTES,
  MEDIA_RENDITION_PROFILES,
} from '../../../../packages/contracts/media-processing.js';
import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';

const object = (properties: Record<string, ApiSchema>, required = Object.keys(properties)): ApiSchema =>
  ({ type: 'object', properties, required, additionalProperties: false });
const integer = (minimum: number, maximum = Number.MAX_SAFE_INTEGER): ApiSchema =>
  ({ type: 'integer', minimum, maximum });
const nullable = (schema: ApiSchema): ApiSchema => ({ ...schema, nullable: true });
const timestamp = { type: 'string', format: 'date-time' };
const codec = { type: 'string', pattern: '^[A-Za-z0-9_.+-]{1,64}$' };
const segmentCount = integer(1, 14_400);

const metadata = object({
  durationMs: integer(1),
  width: integer(1, 16_384),
  height: integer(1, 16_384),
  videoCodec: codec,
  audioCodec: nullable(codec),
  videoBitrateBps: nullable(integer(1)),
  audioBitrateBps: nullable(integer(1)),
});
const audioTrack = object({
  id: integer(0, MAX_MEDIA_AUDIO_TRACKS - 1),
  language: nullable({ type: 'string', pattern: '^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})?$' }),
  name: nullable({ type: 'string', pattern: '^[A-Za-z0-9 ._()-]{1,64}$' }),
  segmentCount,
});
const rendition = object({
  profile: { type: 'string', enum: [...MEDIA_RENDITION_PROFILES] },
  width: integer(2, 1920),
  height: integer(2, 1080),
  videoCodec: { type: 'string', enum: ['h264'] },
  audioCodec: nullable({ type: 'string', enum: ['aac', null] }),
  videoBitrateBps: integer(1),
  audioBitrateBps: nullable(integer(1)),
  segmentCount,
  totalBytes: integer(1, MAX_MEDIA_RENDITION_OUTPUT_BYTES),
  audioTracks: {
    type: 'array', minItems: 1, maxItems: MAX_MEDIA_AUDIO_TRACKS, items: audioTrack,
    description: 'Optional alternate AAC tracks, included only on the first rendition.',
  },
}, ['profile', 'width', 'height', 'videoCodec', 'audioCodec', 'videoBitrateBps', 'audioBitrateBps', 'segmentCount', 'totalBytes']);
const thumbnail = object({
  width: integer(2, 640),
  height: integer(2, 640),
  totalBytes: integer(1, MAX_MEDIA_THUMBNAIL_BYTES),
});
const response = object({
  job: object({
    id: { type: 'string', format: 'uuid' },
    state: { type: 'string', enum: ['waiting_capacity', 'queued', 'probing', 'ready', 'failed', 'cancel_requested', 'canceled'] },
    stage: { type: 'string', enum: ['capacity', 'dispatch', 'probe', 'transcode', 'thumbnail', 'finalize', 'complete'] },
    progressPercent: nullable(integer(0, 100)),
    attemptCount: integer(0),
    errorCode: nullable({
      type: 'string',
      enum: ['probe_unavailable', 'invalid_media', 'unsupported_codec', 'probe_timeout', 'transcode_timeout', 'storage_limit', 'worker_error', null],
    }),
    createdAt: timestamp,
    updatedAt: timestamp,
    completedAt: nullable(timestamp),
  }),
  metadata: { ...nullable(metadata), description: 'Present when the job is ready, otherwise null.' },
  renditions: {
    type: 'array', maxItems: MEDIA_RENDITION_PROFILES.length, items: rendition,
    description: 'Ready HLS renditions in ascending height order. Empty until ready.',
  },
  thumbnail: { ...nullable(thumbnail), description: 'Preview image metadata when available for a ready job.' },
});

export const mediaProcessingContracts: Record<string, OperationContract> = {
  'MediaProcessingController.get': {
    response, description: 'Returns the authenticated owner’s processing job and available output metadata.',
  },
  'MediaProcessingController.retry': {
    noBody: true, response, description: 'Retries a failed or canceled processing job owned by the current account.',
  },
  'MediaProcessingController.cancel': {
    noBody: true, response,
    description: 'Cancels an owned job when possible. Active attempts may enter cancel_requested until the worker stops. Terminal jobs are unchanged.',
  },
};
