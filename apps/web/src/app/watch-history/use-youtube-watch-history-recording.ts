'use client';

import { useEffect, useRef } from 'react';
import { normalizeMediaUrl } from '../media-source';
import { recordWatchHistory, WatchHistoryError } from './watch-history-client';
import { getWatchHistoryAccountId } from './watch-history-account-client';

const MAX_MEDIA_TIME_MS = 7 * 24 * 60 * 60 * 1_000;
const PROGRESS_INTERVAL_MS = 60_000;
const FORCED_PROGRESS_INTERVAL_MS = 15_000;
const MAX_PAUSED_RETRIES = 2;

type Progress = { positionMs: number; durationMs: number };
type RecordingSession = {
  expectedAccountId: string | null;
  sourceUrl: string;
  title: string | null;
  initialRecorded: boolean;
  lastAttemptAt: number;
  retryPending: boolean;
  pausedRetryCount: number;
  progress: Progress | null;
};

type PlaybackProgress = {
  sourceUrl: string | null;
  title: string | null;
  enabled: boolean;
  synchronized: boolean;
  flushSequence: number;
  currentTimeSeconds: number;
  durationSeconds: number;
  isPlaying: boolean;
};

function readProgress(value: PlaybackProgress): Progress | null {
  if (!Number.isFinite(value.currentTimeSeconds) || !Number.isFinite(value.durationSeconds) || value.durationSeconds <= 0) {
    return null;
  }
  const durationMs = Math.min(MAX_MEDIA_TIME_MS, Math.floor(value.durationSeconds * 1_000));
  const positionMs = Math.min(durationMs, MAX_MEDIA_TIME_MS, Math.max(0, Math.floor(value.currentTimeSeconds * 1_000)));
  return Number.isSafeInteger(positionMs) && Number.isSafeInteger(durationMs) && durationMs > 0
    ? { positionMs, durationMs }
    : null;
}

export function useYouTubeWatchHistoryRecording(progress: PlaybackProgress): void {
  const latestRef = useRef(progress);
  latestRef.current = progress;
  const sessionRef = useRef<RecordingSession | null>(null);
  const saveRef = useRef<((forced: boolean) => void) | null>(null);
  const previousFlushRef = useRef<{ sourceUrl: string | null; sequence: number }>({ sourceUrl: null, sequence: 0 });

  const activeSourceUrl = progress.sourceUrl ? normalizeMediaUrl(progress.sourceUrl) : null;
  const latestSession = sessionRef.current;
  if (latestSession && progress.enabled && progress.synchronized && activeSourceUrl === latestSession.sourceUrl) {
    latestSession.title = progress.title;
    latestSession.progress = readProgress(progress) ?? latestSession.progress;
  }

  useEffect(() => {
    const sourceUrl = progress.sourceUrl ? normalizeMediaUrl(progress.sourceUrl) : null;
    if (!progress.enabled || !sourceUrl) {
      sessionRef.current = null;
      saveRef.current = null;
      previousFlushRef.current = { sourceUrl, sequence: progress.flushSequence };
      return;
    }

    const session: RecordingSession = {
      expectedAccountId: null,
      sourceUrl,
      title: progress.title,
      initialRecorded: false,
      lastAttemptAt: 0,
      retryPending: false,
      pausedRetryCount: 0,
      progress: latestRef.current.synchronized ? readProgress(latestRef.current) : null,
    };
    sessionRef.current = session;
    let disposed = false;
    let inFlight = false;
    let forcedSaveQueued = false;
    let forcedTimer: number | null = null;
    let accountLookup: Promise<string | null> | null = null;
    let accountMismatch = false;

    function resolveAccountId(): Promise<string | null> {
      if (session.expectedAccountId) return Promise.resolve(session.expectedAccountId);
      if (accountLookup) return accountLookup;
      const lookup = getWatchHistoryAccountId()
        .then((accountId) => {
          if (!accountId) return null;
          if (!disposed && sessionRef.current === session) session.expectedAccountId = accountId;
          return accountId;
        });
      accountLookup = lookup;
      void lookup.then(() => {
        if (accountLookup === lookup) accountLookup = null;
      });
      return lookup;
    }

    function save(initial: boolean, forced = false, final = false) {
      if (accountMismatch || (!final && (disposed || sessionRef.current !== session))) return;
      const snapshot = session.progress;
      if (!snapshot) return;
      // A final save is only dispatched using the identity already pinned to this
      // session. It must not wait for auth lookup after cleanup, when the cookie may change.
      if (final && !session.expectedAccountId) return;
      if (initial || !session.initialRecorded) {
        if (session.initialRecorded) return;
        session.initialRecorded = true;
      } else {
        const minimumInterval = forced ? FORCED_PROGRESS_INTERVAL_MS : PROGRESS_INTERVAL_MS;
        const elapsed = Date.now() - session.lastAttemptAt;
        if (!forced && elapsed < minimumInterval) return;
        if (forced && session.lastAttemptAt > 0 && elapsed < minimumInterval) {
          if (!final && forcedTimer === null) {
            forcedTimer = window.setTimeout(() => {
              forcedTimer = null;
              save(false, true);
            }, minimumInterval - elapsed);
          }
          return;
        }
      }

      if (inFlight) {
        if (forced && !final) forcedSaveQueued = true;
        return;
      }

      session.lastAttemptAt = Date.now();
      if (session.retryPending && session.pausedRetryCount < MAX_PAUSED_RETRIES) session.pausedRetryCount += 1;
      session.retryPending = false;
      inFlight = true;
      const accountId = final
        ? Promise.resolve(session.expectedAccountId)
        : resolveAccountId();
      void accountId.then((expectedAccountId) => {
        if (!expectedAccountId) {
          session.retryPending = true;
          return null;
        }
        if (!final && (disposed || sessionRef.current !== session)) return null;
        return recordWatchHistory({
          expectedAccountId,
          sourceUrl: session.sourceUrl,
          ...(session.title?.trim() ? { title: session.title.trim() } : {}),
          positionMs: snapshot.positionMs,
          durationMs: snapshot.durationMs,
        });
      }).then((item) => {
        if (!item) return;
        session.retryPending = false;
        session.pausedRetryCount = 0;
      }).catch((cause: unknown) => {
        if (cause instanceof WatchHistoryError && (cause.status === 401 || cause.status === 403)) {
          accountMismatch = true;
          session.retryPending = false;
          return;
        }
        // Watch History is optional and must not interrupt playback.
        session.retryPending = true;
      }).finally(() => {
        inFlight = false;
        if (forcedSaveQueued && !disposed && !accountMismatch) {
          forcedSaveQueued = false;
          save(false, true);
        }
      });
    }

    const saveProgress = (forced: boolean) => save(false, forced);
    saveRef.current = saveProgress;
    save(true);
    const interval = window.setInterval(() => {
      if (latestRef.current.synchronized && (latestRef.current.isPlaying || (session.retryPending && session.pausedRetryCount < MAX_PAUSED_RETRIES))) {
        save(false);
      }
    }, PROGRESS_INTERVAL_MS);

    return () => {
      // Send a final checkpoint immediately only when the forced-save floor allows it.
      // Do not leave delayed writes behind after this session ends: the active account
      // cookie could change before a timer fires.
      save(false, true, true);
      disposed = true;
      if (sessionRef.current === session) sessionRef.current = null;
      if (saveRef.current === saveProgress) saveRef.current = null;
      window.clearInterval(interval);
      if (forcedTimer !== null) window.clearTimeout(forcedTimer);
    };
  }, [progress.enabled, progress.sourceUrl]);

  useEffect(() => {
    if (progress.enabled && progress.synchronized && progress.durationSeconds > 0) saveRef.current?.(false);
  }, [progress.enabled, progress.synchronized, progress.durationSeconds]);

  useEffect(() => {
    const sourceUrl = activeSourceUrl;
    const previous = previousFlushRef.current;
    if (previous.sourceUrl !== sourceUrl || !progress.enabled) {
      previousFlushRef.current = { sourceUrl, sequence: progress.flushSequence };
      return;
    }
    if (!progress.synchronized) return;

    previousFlushRef.current = { sourceUrl, sequence: progress.flushSequence };
    if (sourceUrl && previous.sequence !== progress.flushSequence) {
      saveRef.current?.(true);
    }
  }, [activeSourceUrl, progress.enabled, progress.flushSequence, progress.synchronized]);
}
