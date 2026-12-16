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
};

export const MEDIA_PROCESSING_QUEUE_NAME = 'watch-media-processing';

// Both the processor and its coordinator read this bounded value. The coordinator adds
// MEDIA_PROBE_COORDINATOR_GRACE_MS for processor polling, cancellation, and result delivery.
export const MEDIA_PROBE_TIMEOUT_DEFAULT_MS = 120_000;
export const MEDIA_PROBE_TIMEOUT_MAX_MS = 300_000;
export const MEDIA_PROBE_COORDINATOR_GRACE_MS = 60_000;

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

export type MediaProbeJobPayload = {
  jobId: string;
  ownerId: string;
  assetId: string;
};

export type MediaProbeIpcPayload = MediaProbeJobPayload & { attemptId: string };

export type MediaProbeResult =
  | {
      jobId: string;
      ownerId: string;
      assetId: string;
      attemptId: string;
      outcome: 'ready';
      metadata: MediaProcessingMetadata;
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
const ERROR_CODES: readonly MediaProcessingErrorCode[] = [
  'probe_unavailable', 'invalid_media', 'unsupported_codec', 'probe_timeout', 'worker_error',
];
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
  if (!isRecord(value) || !hasExactKeys(value, ['jobId', 'ownerId', 'assetId', 'attemptId']) ||
    !isUuid(value.jobId) || !isUuid(value.ownerId) || !isUuid(value.assetId) || !isUuid(value.attemptId)) return null;
  return {
    jobId: value.jobId.toLowerCase(),
    ownerId: value.ownerId.toLowerCase(),
    assetId: value.assetId.toLowerCase(),
    attemptId: value.attemptId.toLowerCase(),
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
  if (value.outcome === 'ready' && hasExactKeys(value, ['jobId', 'ownerId', 'assetId', 'attemptId', 'outcome', 'metadata']) &&
    isMetadata(value.metadata)) return { ...ids, outcome: 'ready', metadata: value.metadata };
  if (value.outcome === 'failed' && hasExactKeys(value, ['jobId', 'ownerId', 'assetId', 'attemptId', 'outcome', 'errorCode']) &&
    typeof value.errorCode === 'string' && ERROR_CODES.includes(value.errorCode as MediaProcessingErrorCode)) {
    return { ...ids, outcome: 'failed', errorCode: value.errorCode as MediaProcessingErrorCode };
  }
  if (value.outcome === 'canceled' && hasExactKeys(value, ['jobId', 'ownerId', 'assetId', 'attemptId', 'outcome'])) {
    return { ...ids, outcome: 'canceled' };
  }
  return null;
}

export function readMediaProcessingJobResponse(value: unknown): MediaProcessingJobResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, ['job', 'metadata']) || !isRecord(value.job)) return null;
  const job = value.job;
  if (!hasExactKeys(job, [
    'id', 'state', 'stage', 'progressPercent', 'attemptCount', 'errorCode', 'createdAt', 'updatedAt', 'completedAt',
  ]) || !isUuid(job.id) || typeof job.state !== 'string' || !JOB_STATES.includes(job.state as MediaProcessingState) ||
    typeof job.stage !== 'string' || !JOB_STAGES.includes(job.stage as MediaProcessingStage) ||
    !(job.progressPercent === null || (Number.isSafeInteger(job.progressPercent) &&
      (job.progressPercent as number) >= 0 && (job.progressPercent as number) <= 100)) ||
    !Number.isSafeInteger(job.attemptCount) || (job.attemptCount as number) < 0 ||
    !(job.errorCode === null || (typeof job.errorCode === 'string' && ERROR_CODES.includes(job.errorCode as MediaProcessingErrorCode))) ||
    typeof job.createdAt !== 'string' || !Number.isFinite(Date.parse(job.createdAt)) ||
    typeof job.updatedAt !== 'string' || !Number.isFinite(Date.parse(job.updatedAt)) ||
    !(job.completedAt === null || (typeof job.completedAt === 'string' && Number.isFinite(Date.parse(job.completedAt))))) {
    return null;
  }
  if (value.metadata !== null && !isMetadata(value.metadata)) return null;
  if ((job.state === 'ready') !== (value.metadata !== null)) return null;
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
  };
}
