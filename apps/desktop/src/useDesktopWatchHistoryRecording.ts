import { useEffect, useRef, type RefObject } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { DESKTOP_WATCH_HISTORY_MAX_TIME_MS } from './desktop-watch-history-contracts';

const SAVE_INTERVAL_MS = 60_000;
const MIN_FORCED_SAVE_GAP_MS = 15_000;

export function useDesktopWatchHistoryRecording({
  videoRef,
  enabled,
  expectedAccountId,
  sourceUrl,
  title,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  enabled: boolean;
  expectedAccountId: string;
  sourceUrl: string | null;
  title: string | null;
}) {
  const titleRef = useRef(title);

  useEffect(() => {
    titleRef.current = title;
  }, [title]);

  useEffect(() => {
    if (!enabled || !sourceUrl) return;
    let lastUpdateAt = 0;
    let inFlight = false;
    let forcedSaveQueued = false;
    let forcedTimer: number | null = null;
    let interval: number | null = null;
    let disposed = false;

    const save = async (forced: boolean) => {
      if (disposed) return;
      const video = videoRef.current;
      if (!video || video.readyState < HTMLMediaElement.HAVE_METADATA || !Number.isFinite(video.currentTime)) return;
      if (inFlight) {
        if (forced) forcedSaveQueued = true;
        return;
      }

      const now = Date.now();
      const elapsed = now - lastUpdateAt;
      if (forced && lastUpdateAt > 0 && elapsed < MIN_FORCED_SAVE_GAP_MS) {
        if (forcedTimer === null) {
          forcedTimer = window.setTimeout(() => {
            forcedTimer = null;
            void save(true);
          }, MIN_FORCED_SAVE_GAP_MS - elapsed);
        }
        return;
      }
      if (!forced && elapsed < SAVE_INTERVAL_MS) return;

      const durationMs = Number.isFinite(video.duration)
        ? Math.max(0, Math.min(DESKTOP_WATCH_HISTORY_MAX_TIME_MS, Math.round(video.duration * 1_000)))
        : 0;
      const rawPositionMs = Math.max(0, Math.min(DESKTOP_WATCH_HISTORY_MAX_TIME_MS, Math.round(video.currentTime * 1_000)));
      const positionMs = durationMs > 0 ? Math.min(durationMs, rawPositionMs) : rawPositionMs;
      if (!Number.isSafeInteger(durationMs)) return;
      if (!Number.isSafeInteger(positionMs)) return;

      lastUpdateAt = now;
      inFlight = true;
      try {
        await invoke('desktop_record_watch_history', {
          expectedAccountId,
          sourceUrl,
          title: titleRef.current?.trim() ? titleRef.current : null,
          positionMs,
          durationMs,
        });
      } catch {
        // History is a background convenience and must not interrupt local playback.
      } finally {
        inFlight = false;
        if (forcedSaveQueued && !disposed) {
          forcedSaveQueued = false;
          void save(true);
        }
      }
    };

    const video = videoRef.current;
    if (!video) return;
    const onMetadata = () => void save(false);
    const onPause = () => void save(true);
    const onEnded = () => void save(true);
    video.addEventListener('loadedmetadata', onMetadata);
    video.addEventListener('pause', onPause);
    video.addEventListener('ended', onEnded);
    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) void save(false);
    interval = window.setInterval(() => void save(false), SAVE_INTERVAL_MS);

    return () => {
      void save(true);
      disposed = true;
      video.removeEventListener('loadedmetadata', onMetadata);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('ended', onEnded);
      if (interval !== null) window.clearInterval(interval);
      if (forcedTimer !== null) window.clearTimeout(forcedTimer);
    };
  }, [enabled, expectedAccountId, sourceUrl, videoRef]);
}
