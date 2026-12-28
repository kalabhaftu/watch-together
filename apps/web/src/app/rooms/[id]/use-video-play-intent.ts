'use client';

import { useCallback, useEffect, useRef, type RefObject } from 'react';

type PlayAttempt = { video: HTMLVideoElement; source: string };

/** Owns browser play promises separately from the room's authoritative timeline. */
export function useVideoPlayIntent(
  videoRef: RefObject<HTMLVideoElement | null>,
  source: string,
  setMessage: (message: string) => void,
) {
  const activeSourceRef = useRef(source);
  const pendingRef = useRef<PlayAttempt | null>(null);
  const failedRef = useRef<PlayAttempt | null>(null);
  activeSourceRef.current = source;

  useEffect(() => {
    if (failedRef.current && failedRef.current.source !== source) {
      failedRef.current = null;
      setMessage('');
    }
    return () => {
      if (pendingRef.current?.source === source) pendingRef.current = null;
    };
  }, [setMessage, source]);

  const requestPlay = useCallback(async (video: HTMLVideoElement, userInitiated = false) => {
    const source = activeSourceRef.current;
    const pending = pendingRef.current;
    const failed = failedRef.current;
    if (!userInitiated && ((pending?.video === video && pending.source === source) ||
      (failed?.video === video && failed.source === source))) return;

    // A user gesture may retry even while an earlier automatic play is pending.
    const attempt = { video, source };
    pendingRef.current = attempt;
    const isCurrent = () => pendingRef.current === attempt &&
      videoRef.current === video && activeSourceRef.current === source;
    try {
      await video.play();
      if (!isCurrent()) return;
      failedRef.current = null;
      setMessage('');
    } catch (error) {
      if (!isCurrent()) return;
      const name = typeof error === 'object' && error !== null && 'name' in error ? String(error.name) : '';
      if (name === 'AbortError') return;
      if (name === 'NotAllowedError') {
        failedRef.current = attempt;
        setMessage('Your browser blocked automatic playback. Press “Play on this device” to start the synchronized video.');
      } else if (userInitiated || name === 'NotSupportedError') {
        failedRef.current = attempt;
        setMessage('This browser could not start the video. Check the media format or source.');
      }
    } finally {
      if (pendingRef.current === attempt) pendingRef.current = null;
    }
  }, [setMessage, videoRef]);

  const cancelPlay = useCallback(() => {
    pendingRef.current = null;
    const hadFailure = failedRef.current !== null;
    failedRef.current = null;
    return hadFailure;
  }, []);

  return { requestPlay, cancelPlay, hasFailure: failedRef.current !== null };
}
