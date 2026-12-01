'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { recordWatchHistory } from '../../watch-history/watch-history-client';

const MAX_MEDIA_TIME_MS = 7 * 24 * 60 * 60 * 1_000;
const PROGRESS_INTERVAL_MS = 60_000;
const FORCED_PROGRESS_INTERVAL_MS = 15_000;

type RecordingSession = {
  sourceUrl: string;
  initialRecorded: boolean;
  lastAttemptAt: number;
};

function mediaTimeMs(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  return Math.min(MAX_MEDIA_TIME_MS, Math.floor(seconds * 1_000));
}

export function useWatchHistoryRecording({
  videoRef,
  sourceUrl,
  title,
  isLoaded,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  sourceUrl: string | null;
  title: string | null;
  isLoaded: boolean;
}) {
  const sessionRef = useRef<RecordingSession | null>(null);
  const titleRef = useRef(title);

  useEffect(() => { titleRef.current = title; }, [title]);

  useEffect(() => {
    const video = videoRef.current;
    if (!isLoaded || !sourceUrl || !video) {
      sessionRef.current = null;
      return;
    }
    const recordingVideo: HTMLVideoElement = video;

    const session: RecordingSession = {
      sourceUrl,
      initialRecorded: false,
      lastAttemptAt: 0,
    };
    sessionRef.current = session;
    let disposed = false;

    function recordProgress(initial: boolean, force = false) {
      if (disposed || sessionRef.current !== session || recordingVideo.readyState < HTMLMediaElement.HAVE_METADATA) return;
      const now = Date.now();
      if (initial) {
        if (session.initialRecorded) return;
        session.initialRecorded = true;
      } else {
        const minimumInterval = force ? FORCED_PROGRESS_INTERVAL_MS : PROGRESS_INTERVAL_MS;
        if (!session.initialRecorded || now - session.lastAttemptAt < minimumInterval) return;
      }

      session.lastAttemptAt = now;
      const currentTitle = titleRef.current?.trim();
      void recordWatchHistory({
        sourceUrl: session.sourceUrl,
        ...(currentTitle ? { title: currentTitle } : {}),
        positionMs: mediaTimeMs(recordingVideo.currentTime),
        durationMs: mediaTimeMs(recordingVideo.duration),
      }).catch(() => {
        // History is optional and must not interrupt local playback.
      });
    }

    const onLoadedMetadata = () => {
      // Let the room playback handler first apply the synchronized starting position.
      queueMicrotask(() => recordProgress(true));
    };
    const onTimeUpdate = () => recordProgress(false);
    const onPlaybackStopped = () => recordProgress(false, true);

    recordingVideo.addEventListener('loadedmetadata', onLoadedMetadata);
    recordingVideo.addEventListener('timeupdate', onTimeUpdate);
    recordingVideo.addEventListener('pause', onPlaybackStopped);
    recordingVideo.addEventListener('ended', onPlaybackStopped);
    if (recordingVideo.readyState >= HTMLMediaElement.HAVE_METADATA) queueMicrotask(onLoadedMetadata);

    return () => {
      disposed = true;
      if (sessionRef.current === session) sessionRef.current = null;
      recordingVideo.removeEventListener('loadedmetadata', onLoadedMetadata);
      recordingVideo.removeEventListener('timeupdate', onTimeUpdate);
      recordingVideo.removeEventListener('pause', onPlaybackStopped);
      recordingVideo.removeEventListener('ended', onPlaybackStopped);
    };
  }, [isLoaded, sourceUrl, videoRef]);
}
