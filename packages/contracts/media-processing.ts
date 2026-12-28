export type MediaProcessingState =
  | 'waiting_capacity'
  | 'queued'
  | 'probing'
  | 'ready'
  | 'failed'
  | 'cancel_requested'
  | 'canceled';

export type MediaProcessingStage =
  | 'capacity'
  | 'dispatch'
  | 'probe'
  | 'transcode'
  | 'thumbnail'
  | 'finalize'
  | 'complete';

export type MediaProcessingErrorCode =
  | 'probe_unavailable'
  | 'invalid_media'
  | 'unsupported_codec'
  | 'probe_timeout'
  | 'transcode_timeout'
  | 'storage_limit'
  | 'worker_error';

export type MediaProcessingMetadata = {
  durationMs: number;
  width: number;
  height: number;
  videoCodec: string;
  audioCodec: string | null;
  videoBitrateBps: number | null;
  audioBitrateBps: number | null;
};

export const MEDIA_RENDITION_PROFILES = ['144p', '240p', '360p', '480p', '720p', '1080p'] as const;
export type MediaRenditionProfile = (typeof MEDIA_RENDITION_PROFILES)[number];
export const MAX_MEDIA_RENDITION_OUTPUT_BYTES = 2 * 1024 * 1024 * 1024;
export const MAX_MEDIA_THUMBNAIL_BYTES = 1024 * 1024;
export const MAX_MEDIA_RENDITION_DURATION_MS = 24 * 60 * 60 * 1_000;
export const MEDIA_RENDITION_SEGMENT_SECONDS = 6;
export const MAX_MEDIA_AUDIO_TRACKS = 4;

// Separate audio playlists are stored beside the lowest video rendition.
export type MediaProcessingAudioTrack = {
  id: number;
  language: string | null;
  name: string | null;
  segmentCount: number;
};

export type MediaProcessingRendition = {
  profile: MediaRenditionProfile;
  width: number;
  height: number;
  videoCodec: 'h264';
  audioCodec: 'aac' | null;
  videoBitrateBps: number;
  audioBitrateBps: number | null;
  segmentCount: number;
  totalBytes: number;
  audioTracks?: MediaProcessingAudioTrack[];
};

export type MediaProcessingThumbnail = {
  width: number;
  height: number;
  totalBytes: number;
};

export type MediaProcessingJob = {
  id: string;
  state: MediaProcessingState;
  stage: MediaProcessingStage;
  progressPercent: number | null;
  attemptCount: number;
  errorCode: MediaProcessingErrorCode | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

export type MediaProcessingJobResponse = {
  job: MediaProcessingJob;
  metadata: MediaProcessingMetadata | null;
  renditions: MediaProcessingRendition[];
  thumbnail: MediaProcessingThumbnail | null;
};

export const MEDIA_PROCESSING_QUEUE_NAME = 'watch-media-processing';

// Both the processor and its coordinator read this bounded value. The coordinator adds
// MEDIA_PROBE_COORDINATOR_GRACE_MS for processor polling, cancellation, and result delivery.
export const MEDIA_PROBE_TIMEOUT_DEFAULT_MS = 120_000;
export const MEDIA_PROBE_TIMEOUT_MAX_MS = 300_000;
export const MEDIA_PROBE_COORDINATOR_GRACE_MS = 60_000;
export const MEDIA_TRANSCODE_TIMEOUT_DEFAULT_MS = 1_800_000;
export const MEDIA_TRANSCODE_TIMEOUT_MAX_MS = 7_200_000;
export const MEDIA_TRANSCODE_COORDINATOR_GRACE_MS = 60_000;

export function readMediaProbeTimeoutMs(value: string | undefined): number {
  if (value === undefined || value.trim() === '') return MEDIA_PROBE_TIMEOUT_DEFAULT_MS;
  const trimmed = value.trim();
  if (!/^[1-9]\d*$/.test(trimmed)) throw new Error('MEDIA_PROBE_TIMEOUT_MS must be a positive integer.');
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed > MEDIA_PROBE_TIMEOUT_MAX_MS) {
    throw new Error('MEDIA_PROBE_TIMEOUT_MS is outside the permitted range.');
  }
  return parsed;
}

export function readMediaTranscodeTimeoutMs(value: string | undefined): number {
  if (value === undefined || value.trim() === '') return MEDIA_TRANSCODE_TIMEOUT_DEFAULT_MS;
  const trimmed = value.trim();
  if (!/^[1-9]\d*$/.test(trimmed)) throw new Error('MEDIA_TRANSCODE_TIMEOUT_MS must be a positive integer.');
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed > MEDIA_TRANSCODE_TIMEOUT_MAX_MS) {
    throw new Error('MEDIA_TRANSCODE_TIMEOUT_MS is outside the permitted range.');
  }
  return parsed;
}

export type MediaProbeJobPayload = {
  jobId: string;
  ownerId: string;
  assetId: string;
};

export type MediaProbeIpcPayload = MediaProbeJobPayload & { attemptId: string; outputBudgetBytes: number };

export type MediaProbeResult =
  | {
      jobId: string;
      ownerId: string;
      assetId: string;
      attemptId: string;
      outcome: 'ready';
      metadata: MediaProcessingMetadata;
      renditions: MediaProcessingRendition[];
      thumbnail: MediaProcessingThumbnail | null;
    }
  | {
      jobId: string;
      ownerId: string;
      assetId: string;
      attemptId: string;
      outcome: 'failed';
      errorCode: MediaProcessingErrorCode;
    }
  | { jobId: string; ownerId: string; assetId: string; attemptId: string; outcome: 'canceled' };

const JOB_STATES: readonly MediaProcessingState[] = [
  'waiting_capacity', 'queued', 'probing', 'ready', 'failed', 'cancel_requested', 'canceled',
];
const JOB_STAGES: readonly MediaProcessingStage[] = [
  'capacity', 'dispatch', 'probe', 'transcode', 'thumbnail', 'finalize', 'complete',
];
export const MEDIA_PROCESSING_ERROR_CODES: readonly MediaProcessingErrorCode[] = [
  'probe_unavailable', 'invalid_media', 'unsupported_codec', 'probe_timeout', 'transcode_timeout', 'storage_limit', 'worker_error',
];
const RENDITION_PROFILES: readonly MediaRenditionProfile[] = MEDIA_RENDITION_PROFILES;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODEC_PATTERN = /^[A-Za-z0-9_.+-]{1,64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

function isNullableSafePositiveInteger(value: unknown): value is number | null {
  return value === null || (Number.isSafeInteger(value) && (value as number) > 0);
}

function isMetadata(value: unknown): value is MediaProcessingMetadata {
  if (!isRecord(value) || !hasExactKeys(value, [
    'durationMs', 'width', 'height', 'videoCodec', 'audioCodec', 'videoBitrateBps', 'audioBitrateBps',
  ])) return false;
  return Number.isSafeInteger(value.durationMs) && (value.durationMs as number) > 0 &&
    Number.isSafeInteger(value.width) && (value.width as number) >= 1 && (value.width as number) <= 16_384 &&
    Number.isSafeInteger(value.height) && (value.height as number) >= 1 && (value.height as number) <= 16_384 &&
    typeof value.videoCodec === 'string' && CODEC_PATTERN.test(value.videoCodec) &&
    (value.audioCodec === null || (typeof value.audioCodec === 'string' && CODEC_PATTERN.test(value.audioCodec))) &&
    isNullableSafePositiveInteger(value.videoBitrateBps) && isNullableSafePositiveInteger(value.audioBitrateBps);
}

function isRendition(value: unknown): value is MediaProcessingRendition {
  const keys = [
    'profile', 'width', 'height', 'videoCodec', 'audioCodec', 'videoBitrateBps', 'audioBitrateBps',
    'segmentCount', 'totalBytes',
  ];
  if (!isRecord(value) || !hasExactKeys(value, Object.hasOwn(value, 'audioTracks') ? [...keys, 'audioTracks'] : keys) ||
    typeof value.profile !== 'string' || !RENDITION_PROFILES.includes(value.profile as MediaRenditionProfile)) {
    return false;
  }
  if (Object.hasOwn(value, 'audioTracks') && (value.audioCodec !== 'aac' || !isMediaProcessingAudioTracks(value.audioTracks))) return false;
  const profileHeight = Number(value.profile.slice(0, -1));
  const profileWidth = profileHeight === 144 ? 256 : profileHeight === 240 ? 426 : profileHeight === 360 ? 640 :
    profileHeight === 480 ? 854 : profileHeight === 720 ? 1_280 : 1_920;
  return Number.isSafeInteger(value.width) && (value.width as number) >= 2 && (value.width as number) <= profileWidth &&
    (value.width as number) % 2 === 0 && Number.isSafeInteger(value.height) &&
    (value.height as number) >= 2 && (value.height as number) <= profileHeight && (value.height as number) % 2 === 0 &&
    value.videoCodec === 'h264' && (value.audioCodec === null || value.audioCodec === 'aac') &&
    Number.isSafeInteger(value.videoBitrateBps) && (value.videoBitrateBps as number) > 0 &&
    isNullableSafePositiveInteger(value.audioBitrateBps) &&
    Number.isSafeInteger(value.segmentCount) && (value.segmentCount as number) >= 1 && (value.segmentCount as number) <= 14_400 &&
    Number.isSafeInteger(value.totalBytes) && (value.totalBytes as number) > 0 &&
    (value.totalBytes as number) <= MAX_MEDIA_RENDITION_OUTPUT_BYTES;
}

function isAudioTrack(value: unknown, id: number): value is MediaProcessingAudioTrack {
  return isRecord(value) && hasExactKeys(value, ['id', 'language', 'name', 'segmentCount']) && value.id === id &&
    (value.language === null || (typeof value.language === 'string' && /^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})?$/.test(value.language))) &&
    (value.name === null || (typeof value.name === 'string' && /^[A-Za-z0-9 ._()-]{1,64}$/.test(value.name))) &&
    Number.isSafeInteger(value.segmentCount) && (value.segmentCount as number) >= 1 && (value.segmentCount as number) <= 14_400;
}

export function isMediaProcessingAudioTracks(value: unknown): value is MediaProcessingAudioTrack[] {
  return Array.isArray(value) && value.length >= 1 && value.length <= MAX_MEDIA_AUDIO_TRACKS &&
    value.every((track: unknown, id: number) => isAudioTrack(track, id));
}

function hasValidAudioTrackPlacement(renditions: MediaProcessingRendition[]): boolean {
  return renditions.every((rendition, index) => index === 0 || rendition.audioTracks === undefined);
}

function isThumbnail(value: unknown): value is MediaProcessingThumbnail {
  if (!isRecord(value) || !hasExactKeys(value, ['width', 'height', 'totalBytes'])) return false;
  return Number.isSafeInteger(value.width) && (value.width as number) >= 2 && (value.width as number) <= 640 &&
    (value.width as number) % 2 === 0 && Number.isSafeInteger(value.height) &&
    (value.height as number) >= 2 && (value.height as number) <= 640 && (value.height as number) % 2 === 0 &&
    Number.isSafeInteger(value.totalBytes) && (value.totalBytes as number) > 0 &&
    (value.totalBytes as number) <= MAX_MEDIA_THUMBNAIL_BYTES;
}

export function readMediaProbeJobPayload(value: unknown): MediaProbeJobPayload | null {
  if (!isRecord(value) || !hasExactKeys(value, ['jobId', 'ownerId', 'assetId']) ||
    !isUuid(value.jobId) || !isUuid(value.ownerId) || !isUuid(value.assetId)) return null;
  return {
    jobId: value.jobId.toLowerCase(),
    ownerId: value.ownerId.toLowerCase(),
    assetId: value.assetId.toLowerCase(),
  };
}

export function readMediaProbeIpcPayload(value: unknown): MediaProbeIpcPayload | null {
  if (!isRecord(value) || !hasExactKeys(value, ['jobId', 'ownerId', 'assetId', 'attemptId', 'outputBudgetBytes']) ||
    !isUuid(value.jobId) || !isUuid(value.ownerId) || !isUuid(value.assetId) || !isUuid(value.attemptId) ||
    !Number.isSafeInteger(value.outputBudgetBytes) || (value.outputBudgetBytes as number) < 0 ||
    (value.outputBudgetBytes as number) > MAX_MEDIA_RENDITION_OUTPUT_BYTES) return null;
  return {
    jobId: value.jobId.toLowerCase(),
    ownerId: value.ownerId.toLowerCase(),
    assetId: value.assetId.toLowerCase(),
    attemptId: value.attemptId.toLowerCase(),
    outputBudgetBytes: value.outputBudgetBytes as number,
  };
}

export function readMediaProbeResult(value: unknown): MediaProbeResult | null {
  if (!isRecord(value) || !isUuid(value.jobId) || !isUuid(value.ownerId) || !isUuid(value.assetId) ||
    !isUuid(value.attemptId) ||
    typeof value.outcome !== 'string') return null;
  const ids = {
    jobId: value.jobId.toLowerCase(),
    ownerId: value.ownerId.toLowerCase(),
    assetId: value.assetId.toLowerCase(),
    attemptId: value.attemptId.toLowerCase(),
  };
  if (value.outcome === 'ready' && hasExactKeys(value, [
    'jobId', 'ownerId', 'assetId', 'attemptId', 'outcome', 'metadata', 'renditions', 'thumbnail',
  ]) && isMetadata(value.metadata) && Array.isArray(value.renditions) &&
    value.renditions.length <= RENDITION_PROFILES.length && value.renditions.every(isRendition) &&
    hasValidAudioTrackPlacement(value.renditions) &&
    new Set(value.renditions.map((rendition) => rendition.profile)).size === value.renditions.length &&
    (value.thumbnail === null || isThumbnail(value.thumbnail)) &&
    value.renditions.reduce((sum, rendition) => sum + rendition.totalBytes, 0) +
      (value.thumbnail === null ? 0 : value.thumbnail.totalBytes) <= MAX_MEDIA_RENDITION_OUTPUT_BYTES) {
    return {
      ...ids,
      outcome: 'ready',
      metadata: value.metadata,
      renditions: value.renditions,
      thumbnail: value.thumbnail,
    };
  }
  if (value.outcome === 'failed' && hasExactKeys(value, ['jobId', 'ownerId', 'assetId', 'attemptId', 'outcome', 'errorCode']) &&
    typeof value.errorCode === 'string' && MEDIA_PROCESSING_ERROR_CODES.includes(value.errorCode as MediaProcessingErrorCode)) {
    return { ...ids, outcome: 'failed', errorCode: value.errorCode as MediaProcessingErrorCode };
  }
  if (value.outcome === 'canceled' && hasExactKeys(value, ['jobId', 'ownerId', 'assetId', 'attemptId', 'outcome'])) {
    return { ...ids, outcome: 'canceled' };
  }
  return null;
}

export function readMediaProcessingJobResponse(value: unknown): MediaProcessingJobResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, ['job', 'metadata', 'renditions', 'thumbnail']) || !isRecord(value.job)) return null;
  const job = value.job;
  if (!hasExactKeys(job, [
    'id', 'state', 'stage', 'progressPercent', 'attemptCount', 'errorCode', 'createdAt', 'updatedAt', 'completedAt',
  ]) || !isUuid(job.id) || typeof job.state !== 'string' || !JOB_STATES.includes(job.state as MediaProcessingState) ||
    typeof job.stage !== 'string' || !JOB_STAGES.includes(job.stage as MediaProcessingStage) ||
    !(job.progressPercent === null || (Number.isSafeInteger(job.progressPercent) &&
      (job.progressPercent as number) >= 0 && (job.progressPercent as number) <= 100)) ||
    !Number.isSafeInteger(job.attemptCount) || (job.attemptCount as number) < 0 ||
    !(job.errorCode === null || (typeof job.errorCode === 'string' && MEDIA_PROCESSING_ERROR_CODES.includes(job.errorCode as MediaProcessingErrorCode))) ||
    typeof job.createdAt !== 'string' || !Number.isFinite(Date.parse(job.createdAt)) ||
    typeof job.updatedAt !== 'string' || !Number.isFinite(Date.parse(job.updatedAt)) ||
    !(job.completedAt === null || (typeof job.completedAt === 'string' && Number.isFinite(Date.parse(job.completedAt))))) {
    return null;
  }
  if (value.metadata !== null && !isMetadata(value.metadata)) return null;
  if (!Array.isArray(value.renditions) || value.renditions.length > RENDITION_PROFILES.length ||
    !value.renditions.every(isRendition) ||
    !hasValidAudioTrackPlacement(value.renditions) ||
    new Set(value.renditions.map((rendition) => (rendition as MediaProcessingRendition).profile)).size !== value.renditions.length ||
    (value.thumbnail !== null && !isThumbnail(value.thumbnail)) ||
    value.renditions.reduce((sum, rendition) => sum + (rendition as MediaProcessingRendition).totalBytes, 0) +
      (value.thumbnail === null ? 0 : (value.thumbnail as MediaProcessingThumbnail).totalBytes) > MAX_MEDIA_RENDITION_OUTPUT_BYTES ||
    (job.state === 'ready') !== (value.metadata !== null) ||
    (job.state !== 'ready' && (value.renditions.length > 0 || value.thumbnail !== null))) return null;
  return {
    job: {
      id: job.id.toLowerCase(),
      state: job.state as MediaProcessingState,
      stage: job.stage as MediaProcessingStage,
      progressPercent: job.progressPercent as number | null,
      attemptCount: job.attemptCount as number,
      errorCode: job.errorCode as MediaProcessingErrorCode | null,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      completedAt: job.completedAt as string | null,
    },
    metadata: value.metadata as MediaProcessingMetadata | null,
    renditions: value.renditions as MediaProcessingRendition[],
    thumbnail: value.thumbnail as MediaProcessingThumbnail | null,
  };
}
