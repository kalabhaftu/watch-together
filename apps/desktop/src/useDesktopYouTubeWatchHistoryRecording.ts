import { useEffect, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { isWatchHistoryId } from '../../../packages/contracts/watch-history';
import { youtubeVideoIdFromUrl } from '../../../packages/contracts/youtube-playback';
import { normalizeDesktopMediaUrl } from './desktop-media-source';
import { DESKTOP_WATCH_HISTORY_MAX_TIME_MS } from './desktop-watch-history-contracts';

const SAVE_INTERVAL_MS = 60_000;
const MIN_FORCED_SAVE_GAP_MS = 15_000;

type ProgressSnapshot = {
  sourceUrl: string;
  title: string | null;
  positionMs: number;
  durationMs: number;
};

type RecordingSession = {
  expectedAccountId: string;
  mediaKey: string;
  latest: ProgressSnapshot | null;
  finalSnapshot: ProgressSnapshot | null;
  lastProgressFlushSequence: number;
  synchronized: boolean;
  isPlayerPlaying: boolean;
  pausedRetrySequence: number | null;
  pausedRetrySnapshot: ProgressSnapshot | null;
  pausedRetryPending: boolean;
  pausedRetryAttempts: number;
  inFlight: boolean;
  forcedSaveQueued: boolean;
  forcedSnapshot: ProgressSnapshot | null;
  forcedTimer: number | null;
  interval: number;
  closed: boolean;
};

type RateState = { lastWriteAt: number };
type WriteContext = { pausedSequence: number | null };
const MAX_PAUSED_SAVE_RETRIES = 2;

function progressSnapshot(
  sourceUrl: string,
  title: string | null,
  currentTimeSeconds: number,
  durationSeconds: number,
): ProgressSnapshot | null {
  if (!Number.isFinite(currentTimeSeconds) || !Number.isFinite(durationSeconds)) return null;

  const durationMs = Math.max(0, Math.min(
    DESKTOP_WATCH_HISTORY_MAX_TIME_MS,
    Math.round(durationSeconds * 1_000),
  ));
  if (durationMs <= 0) return null;

  const rawPositionMs = Math.max(0, Math.min(
    DESKTOP_WATCH_HISTORY_MAX_TIME_MS,
    Math.round(currentTimeSeconds * 1_000),
  ));
  return {
    sourceUrl,
    title: title?.trim() ? title.trim() : null,
    positionMs: Math.min(durationMs, rawPositionMs),
    durationMs,
  };
}

function save(
  session: RecordingSession,
  rateState: RateState,
  forced: boolean,
  override?: ProgressSnapshot,
  terminalAttempt = false,
  allowUnsynchronized = false,
  retryAttempt = false,
): void {
  if (session.closed && !terminalAttempt) return;
  if (!terminalAttempt && !allowUnsynchronized && !session.synchronized) return;
  const snapshot = override ?? (session.closed ? session.finalSnapshot : session.latest);
  if (!snapshot || snapshot.durationMs <= 0) return;

  if (session.inFlight) {
    if (forced && !terminalAttempt && !session.closed) {
      session.forcedSaveQueued = true;
      session.forcedSnapshot = snapshot;
    }
    return;
  }

  const now = Date.now();
  const elapsed = now - rateState.lastWriteAt;
  if (forced && rateState.lastWriteAt > 0 && elapsed < MIN_FORCED_SAVE_GAP_MS) {
    if (terminalAttempt) return;
    session.forcedSnapshot = snapshot;
    if (session.forcedTimer === null) {
      session.forcedTimer = window.setTimeout(() => {
        session.forcedTimer = null;
        if (session.closed) return;
        const forcedSnapshot = session.forcedSnapshot ?? session.latest;
        session.forcedSnapshot = null;
        if (forcedSnapshot) save(session, rateState, true, forcedSnapshot, false, true);
      }, MIN_FORCED_SAVE_GAP_MS - elapsed);
    }
    return;
  }
  if (rateState.lastWriteAt > 0 && !forced && elapsed < SAVE_INTERVAL_MS) return;

  const payload = {
    expectedAccountId: session.expectedAccountId,
    sourceUrl: snapshot.sourceUrl,
    title: snapshot.title,
    positionMs: snapshot.positionMs,
    durationMs: snapshot.durationMs,
  };
  rateState.lastWriteAt = now;
  session.inFlight = true;
  const writeContext: WriteContext = {
    pausedSequence: !terminalAttempt && !session.isPlayerPlaying
      ? session.pausedRetrySequence
      : null,
  };
  if (retryAttempt && writeContext.pausedSequence !== null) {
    session.pausedRetryAttempts += 1;
    session.pausedRetryPending = false;
  }

  const finishWrite = (succeeded: boolean) => {
    if (session.closed || writeContext.pausedSequence === null) return;
    if (session.isPlayerPlaying || session.pausedRetrySequence !== writeContext.pausedSequence) return;

    if (succeeded) {
      session.pausedRetryPending = false;
      session.pausedRetryAttempts = 0;
      return;
    }

    session.pausedRetryPending = session.pausedRetryAttempts < MAX_PAUSED_SAVE_RETRIES;
  };

  const finishQueuedForcedSave = () => {
    session.inFlight = false;
    if (session.closed) {
      session.forcedSaveQueued = false;
      return;
    }
    if (!session.forcedSaveQueued) return;
    session.forcedSaveQueued = false;
    const forcedSnapshot = session.forcedSnapshot ?? session.latest;
    session.forcedSnapshot = null;
    if (forcedSnapshot) save(session, rateState, true, forcedSnapshot, false, true);
  };

  let request: Promise<unknown>;
  try {
    request = invoke('desktop_record_watch_history', payload);
  } catch {
    finishWrite(false);
    finishQueuedForcedSave();
    return;
  }
  void request
    .then(
      () => finishWrite(true),
      () => finishWrite(false),
    )
    .finally(finishQueuedForcedSave);
}

function closeSession(
  session: RecordingSession,
  rateState: RateState,
  latestRendered: {
    mediaKey: string | null;
    snapshot: ProgressSnapshot | null;
  },
): void {
  if (session.closed) return;
  window.clearInterval(session.interval);
  if (session.forcedTimer !== null) {
    window.clearTimeout(session.forcedTimer);
    session.forcedTimer = null;
  }

  // Use only a render snapshot for this video; a newly selected video's values
  // (or the old player's zeroed teardown state) cannot replace this session's data.
  session.finalSnapshot = latestRendered.mediaKey === session.mediaKey
    ? latestRendered.snapshot ?? session.latest
    : session.latest;
  session.forcedSaveQueued = false;
  session.forcedSnapshot = null;
  session.pausedRetryPending = false;
  session.pausedRetrySnapshot = null;
  session.pausedRetrySequence = null;
  if (session.finalSnapshot) save(session, rateState, true, session.finalSnapshot, true);
  // Initiate any permitted final write synchronously; promise completion cannot enqueue
  // another request after teardown, when the Tauri cookie jar may belong to another user.
  session.closed = true;
}

export function useDesktopYouTubeWatchHistoryRecording({
  enabled,
  expectedAccountId,
  sourceUrl,
  title,
  currentTimeSeconds,
  durationSeconds,
  isPlayerPlaying,
  isSynchronized,
  progressFlushSequence,
}: {
  enabled: boolean;
  expectedAccountId: string;
  sourceUrl: string | null;
  title: string | null;
  currentTimeSeconds: number;
  durationSeconds: number;
  isPlayerPlaying: boolean;
  isSynchronized: boolean;
  /** Increments on paused/ended IFrame states, not on buffering. */
  progressFlushSequence: number;
}) {
  const sessionRef = useRef<RecordingSession | null>(null);
  const rateStateRef = useRef<RateState>({ lastWriteAt: 0 });
  const lastMediaKeyRef = useRef<string | null>(null);
  const waitingForReadyCycleRef = useRef<string | null>(null);
  const renderedProgressRef = useRef<{
    mediaKey: string | null;
    snapshot: ProgressSnapshot | null;
    progressFlushSequence: number;
    isPlayerPlaying: boolean;
  }>({
    mediaKey: null,
    snapshot: null,
    progressFlushSequence: 0,
    isPlayerPlaying,
  });

  const normalizedSourceUrl = sourceUrl ? normalizeDesktopMediaUrl(sourceUrl) : null;
  const normalizedAccountId = isWatchHistoryId(expectedAccountId) ? expectedAccountId.toLowerCase() : null;
  const mediaKey = normalizedSourceUrl ? youtubeVideoIdFromUrl(normalizedSourceUrl) : null;
  const activeSession = sessionRef.current;
  const hasPendingFlushEvent = Boolean(
    mediaKey && activeSession?.mediaKey === mediaKey &&
    activeSession.lastProgressFlushSequence !== progressFlushSequence,
  );
  renderedProgressRef.current = {
    mediaKey,
    snapshot: (isSynchronized || hasPendingFlushEvent) && normalizedSourceUrl && mediaKey
      ? progressSnapshot(normalizedSourceUrl, title, currentTimeSeconds, durationSeconds)
      : null,
    progressFlushSequence,
    isPlayerPlaying,
  };

  useEffect(() => {
    if (!mediaKey) {
      lastMediaKeyRef.current = null;
      waitingForReadyCycleRef.current = null;
      return;
    }

    if (!enabled || !normalizedAccountId) {
      if (waitingForReadyCycleRef.current === mediaKey) {
        waitingForReadyCycleRef.current = null;
      }
      lastMediaKeyRef.current = mediaKey;
      return;
    }

    if (waitingForReadyCycleRef.current === mediaKey) return;
    if (lastMediaKeyRef.current !== null && lastMediaKeyRef.current !== mediaKey) {
      // A changed video ID can still be accompanied by the previous player's ready
      // progress for one render. Wait for that player hook to report idle before arming.
      waitingForReadyCycleRef.current = mediaKey;
      return;
    }

    const session: RecordingSession = {
      expectedAccountId: normalizedAccountId,
      mediaKey,
      latest: null,
      finalSnapshot: null,
      lastProgressFlushSequence: renderedProgressRef.current.progressFlushSequence,
      synchronized: false,
      isPlayerPlaying: renderedProgressRef.current.isPlayerPlaying,
      pausedRetrySequence: renderedProgressRef.current.isPlayerPlaying
        ? null
        : renderedProgressRef.current.progressFlushSequence,
      pausedRetrySnapshot: null,
      pausedRetryPending: false,
      pausedRetryAttempts: 0,
      inFlight: false,
      forcedSaveQueued: false,
      forcedSnapshot: null,
      forcedTimer: null,
      interval: 0,
      closed: false,
    };
    sessionRef.current = session;
    lastMediaKeyRef.current = mediaKey;
    session.interval = window.setInterval(() => {
      if (
        session.pausedRetryPending &&
        !session.isPlayerPlaying &&
        session.synchronized &&
        session.pausedRetrySequence !== null &&
        session.pausedRetrySnapshot &&
        session.pausedRetryAttempts < MAX_PAUSED_SAVE_RETRIES
      ) {
        save(
          session,
          rateStateRef.current,
          false,
          session.pausedRetrySnapshot,
          false,
          true,
          true,
        );
        return;
      }
      save(session, rateStateRef.current, false);
    }, SAVE_INTERVAL_MS);

    return () => {
      closeSession(session, rateStateRef.current, renderedProgressRef.current);
      if (sessionRef.current === session) sessionRef.current = null;
    };
  }, [enabled, mediaKey, normalizedAccountId]);

  useEffect(() => {
    const session = sessionRef.current;
    if (!enabled || !normalizedAccountId || !normalizedSourceUrl || !mediaKey || !session || session.mediaKey !== mediaKey) return;

    const flushRequested = session.lastProgressFlushSequence !== progressFlushSequence;
    session.lastProgressFlushSequence = progressFlushSequence;
    session.isPlayerPlaying = isPlayerPlaying;
    if (isPlayerPlaying) {
      session.pausedRetrySequence = null;
      session.pausedRetrySnapshot = null;
      session.pausedRetryPending = false;
      session.pausedRetryAttempts = 0;
    } else if (flushRequested || session.pausedRetrySequence === null) {
      session.pausedRetrySequence = progressFlushSequence;
      session.pausedRetrySnapshot = null;
      session.pausedRetryPending = false;
      session.pausedRetryAttempts = 0;
    }
    const next = progressSnapshot(
      normalizedSourceUrl,
      title,
      currentTimeSeconds,
      durationSeconds,
    );
    if (!next || (!isSynchronized && !flushRequested)) {
      session.synchronized = false;
      return;
    }

    session.latest = next;
    session.synchronized = isSynchronized;
    if (!isPlayerPlaying) session.pausedRetrySnapshot = next;
    if (session.forcedTimer !== null && isSynchronized) session.forcedSnapshot = next;

    if (flushRequested) {
      // The shared hook increments only for pause/end, so this is safe even if the
      // room revision has not yet caught up; buffering never reaches this branch.
      save(session, rateStateRef.current, true, next, false, true);
    } else if (rateStateRef.current.lastWriteAt === 0) {
      save(session, rateStateRef.current, false);
    }
  }, [enabled, normalizedAccountId, normalizedSourceUrl, mediaKey, title, currentTimeSeconds, durationSeconds, isPlayerPlaying, isSynchronized, progressFlushSequence]);
}
