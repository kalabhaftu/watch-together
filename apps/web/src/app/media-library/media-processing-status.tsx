'use client';

import { useEffect, useRef, useState } from 'react';
import type {
  MediaProcessingErrorCode,
  MediaProcessingJobResponse,
  MediaProcessingMetadata,
  MediaProcessingStage,
  MediaProcessingState,
} from '../../../../../packages/contracts/media-processing';
import {
  cancelMediaProcessing,
  loadMediaProcessing,
  MediaLibraryError,
  retryMediaProcessing,
} from './media-library-client';
import styles from './media-library.module.css';

type Props = { assetId: string; onLibraryChanged(): Promise<void> | void };

const POLL_INTERVAL_MS = 5_000;

const activeStates: readonly MediaProcessingState[] = [
  'waiting_capacity', 'queued', 'probing', 'cancel_requested',
];

const stateLabels: Record<MediaProcessingState, string> = {
  waiting_capacity: 'Waiting for capacity',
  queued: 'Queued',
  probing: 'Inspecting media',
  ready: 'Ready',
  failed: 'Needs attention',
  cancel_requested: 'Stopping',
  canceled: 'Canceled',
};

const stageLabels: Record<MediaProcessingStage, string> = {
  capacity: 'Waiting for a processing slot',
  dispatch: 'Sending the job to a media worker',
  probe: 'Inspecting video and audio details',
  transcode: 'Preparing playback versions',
  thumbnail: 'Creating a preview image',
  finalize: 'Saving media details',
  complete: 'Media inspection complete',
};

const errorMessages: Record<MediaProcessingErrorCode, string> = {
  probe_unavailable: 'The media inspection tool is unavailable. Try again later.',
  invalid_media: 'The file could not be read as supported media.',
  unsupported_codec: 'This video uses a codec the service cannot process.',
  probe_timeout: 'Media inspection took too long. You can retry it.',
  transcode_timeout: 'Preparing playback versions took too long. You can retry processing.',
  storage_limit: 'There is not enough media storage available to prepare playback versions.',
  worker_error: 'The media worker could not finish this job. You can retry it.',
};

function isActive(state: MediaProcessingState): boolean {
  return activeStates.includes(state);
}

function messageFor(error: unknown): string {
  if (error instanceof MediaLibraryError) return error.message;
  return 'Media processing is temporarily unavailable.';
}

function formatDuration(durationMs: number): string {
  const totalSeconds = Math.floor(durationMs / 1_000);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const hours = Math.floor(totalSeconds / 3_600);
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${Math.floor(totalSeconds / 60)}:${String(seconds).padStart(2, '0')}`;
}

function formatBitrate(value: number | null): string {
  if (value === null) return 'Not reported';
  const unit = value >= 1_000_000 ? 'Mb/s' : value >= 1_000 ? 'kb/s' : 'b/s';
  const divisor = value >= 1_000_000 ? 1_000_000 : value >= 1_000 ? 1_000 : 1;
  return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(value / divisor)} ${unit}`;
}

function MetadataDetails({ metadata }: { metadata: MediaProcessingMetadata }) {
  return (
    <dl className={styles.processingMetadata}>
      <div><dt>Duration</dt><dd>{formatDuration(metadata.durationMs)}</dd></div>
      <div><dt>Resolution</dt><dd>{metadata.width} × {metadata.height}</dd></div>
      <div><dt>Video codec</dt><dd>{metadata.videoCodec}</dd></div>
      <div><dt>Audio codec</dt><dd>{metadata.audioCodec ?? 'No audio stream'}</dd></div>
      <div><dt>Video bitrate</dt><dd>{formatBitrate(metadata.videoBitrateBps)}</dd></div>
      <div><dt>Audio bitrate</dt><dd>{formatBitrate(metadata.audioBitrateBps)}</dd></div>
    </dl>
  );
}

export function MediaProcessingStatus({ assetId, onLibraryChanged }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [result, setResult] = useState<MediaProcessingJobResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'cancel' | 'retry' | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const resultRef = useRef<MediaProcessingJobResponse | null>(null);

  useEffect(() => {
    if (!expanded) return;
    const controller = new AbortController();
    let disposed = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;

    async function poll(): Promise<void> {
      try {
        const next = await loadMediaProcessing(assetId, controller.signal);
        if (disposed) return;
        const wasReady = resultRef.current?.job.state === 'ready';
        resultRef.current = next;
        setResult(next);
        setError(null);
        if (!wasReady && next.job.state === 'ready' && next.thumbnail !== null) {
          void Promise.resolve(onLibraryChanged()).catch(() => undefined);
        }
        if (isActive(next.job.state)) timeout = setTimeout(() => void poll(), POLL_INTERVAL_MS);
      } catch (cause) {
        if (disposed || controller.signal.aborted) return;
        setError(messageFor(cause));
        const current = resultRef.current;
        if (current && isActive(current.job.state)) timeout = setTimeout(() => void poll(), POLL_INTERVAL_MS);
      }
    }

    void poll();
    return () => {
      disposed = true;
      controller.abort();
      if (timeout) clearTimeout(timeout);
    };
  }, [assetId, expanded, onLibraryChanged, refreshKey]);

  async function runAction(action: 'cancel' | 'retry'): Promise<void> {
    setBusy(action);
    setError(null);
    try {
      const next = action === 'cancel'
        ? await cancelMediaProcessing(assetId)
        : await retryMediaProcessing(assetId);
      resultRef.current = next;
      setResult(next);
      setRefreshKey((value) => value + 1);
    } catch (cause) {
      setError(messageFor(cause));
    } finally {
      setBusy(null);
    }
  }

  const job = result?.job;
  const state = job?.state;
  const active = state !== undefined && isActive(state);

  return (
    <details
      className={styles.processingDetails}
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary className={styles.processingSummary}>
        Media inspection and details{state ? ` · ${stateLabels[state]}` : ''}
      </summary>
      <div className={styles.processingContent} aria-busy={busy !== null || active}>
        {error ? <p className={styles.error} role="alert">{error}</p> : null}
        {!result && !error ? <p className={styles.status} role="status">Loading media status…</p> : null}
        {job ? (
          <div className={styles.processingStatus} role="status" aria-live="polite">
            <div className={styles.processingHeading}>
              <strong>{stateLabels[job.state]}</strong>
              {job.progressPercent !== null ? (
                <span>{job.state === 'ready' ? 'Complete' : `Estimated ${job.progressPercent}%`}</span>
              ) : null}
            </div>
            <p>{stageLabels[job.stage]}</p>
            {job.progressPercent !== null ? (
              <div
                className={styles.progressTrack}
                role="progressbar"
                aria-label={job.state === 'ready' ? 'Media processing complete' : 'Estimated media processing progress'}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={job.progressPercent}
                aria-valuetext={job.state === 'ready'
                  ? 'Complete'
                  : `Estimated ${job.progressPercent}% complete`}
              >
                <span style={{ width: `${job.progressPercent}%` }} />
              </div>
            ) : null}
            {job.state === 'failed' && job.errorCode
              ? <p className={styles.processingError}>{errorMessages[job.errorCode]}</p>
              : null}
            {job.state === 'cancel_requested'
              ? <p>Cancellation was requested. The worker is stopping the current operation safely.</p>
              : null}
            {job.state === 'ready' && result.metadata
              ? <MetadataDetails metadata={result.metadata} />
              : null}
            {job.state === 'ready' && result.renditions.length > 0
              ? <p>Adaptive playback ready: {result.renditions.map((rendition) => rendition.profile).join(', ')}.</p>
              : null}
            {job.state === 'ready' && result.renditions.length === 0
              ? <p>No adaptive version was generated. The original upload remains available.</p>
              : null}
            {active ? (
              <div className={styles.processingActions}>
                {job.state === 'cancel_requested' ? (
                  <span>Stopping…</span>
                ) : (
                  <button
                    className={styles.textButton}
                    type="button"
                    onClick={() => void runAction('cancel')}
                    disabled={busy !== null}
                  >
                    {busy === 'cancel' ? 'Requesting stop…' : 'Cancel processing'}
                  </button>
                )}
              </div>
            ) : state === 'failed' || state === 'canceled' ? (
              <div className={styles.processingActions}>
                <button
                  className={styles.secondaryButton}
                  type="button"
                  onClick={() => void runAction('retry')}
                  disabled={busy !== null}
                >
                  {busy === 'retry' ? 'Retrying…' : 'Retry inspection'}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </details>
  );
}
