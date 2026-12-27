'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useAutoDismiss } from './use-auto-dismiss';

type WebkitFullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type WebkitFullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

type WebkitFullscreenVideo = HTMLVideoElement & {
  webkitEnterFullscreen?: () => void;
  webkitExitFullscreen?: () => void;
  webkitSupportsFullscreen?: boolean;
};

function readFullscreenElement(): Element | null {
  const webkitDocument = document as WebkitFullscreenDocument;
  return document.fullscreenElement ?? webkitDocument.webkitFullscreenElement ?? null;
}

export function usePlaybackFullscreen(
  activeVideoRef: RefObject<HTMLVideoElement | null>,
  enabled: boolean,
  containerRef?: RefObject<HTMLElement | null>,
) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const nativeVideoFullscreenRef = useRef(false);
  const attachedVideoRef = useRef<HTMLVideoElement | null>(null);
  const theaterClassOwnedRef = useRef(false);
  const theaterRef = useRef(false);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [theaterFallback, setTheaterFallback] = useState(false);
  const [cinemaError, setCinemaError] = useState('');
  useAutoDismiss(cinemaError, () => setCinemaError(''), 8_000);

  const fullscreenTarget = useCallback(
    () => containerRef?.current ?? stageRef.current,
    [containerRef],
  );

  const syncCinemaMode = useCallback(() => {
    const target = fullscreenTarget();
    setCinemaMode(
      (target !== null && readFullscreenElement() === target) ||
        (target !== null && target.classList.contains('is-theater')) ||
        nativeVideoFullscreenRef.current ||
        theaterRef.current,
    );
  }, [fullscreenTarget]);

  const onNativeVideoFullscreenStart = useCallback(() => {
    nativeVideoFullscreenRef.current = true;
    setCinemaMode(true);
  }, []);

  const onNativeVideoFullscreenEnd = useCallback(() => {
    nativeVideoFullscreenRef.current = false;
    syncCinemaMode();
  }, [syncCinemaMode]);

  const attachNativeVideoListeners = useCallback(
    (video: HTMLVideoElement) => {
      if (attachedVideoRef.current === video) return;
      if (attachedVideoRef.current) {
        attachedVideoRef.current.removeEventListener('webkitbeginfullscreen', onNativeVideoFullscreenStart);
        attachedVideoRef.current.removeEventListener('webkitendfullscreen', onNativeVideoFullscreenEnd);
      }
      attachedVideoRef.current = video;
      video.addEventListener('webkitbeginfullscreen', onNativeVideoFullscreenStart);
      video.addEventListener('webkitendfullscreen', onNativeVideoFullscreenEnd);
    },
    [onNativeVideoFullscreenEnd, onNativeVideoFullscreenStart],
  );

  const disableTheater = useCallback(() => {
    theaterRef.current = false;
    setTheaterFallback(false);
    const target = fullscreenTarget();
    target?.classList.remove('is-theater');
    setCinemaMode(
      (target !== null && readFullscreenElement() === target) || nativeVideoFullscreenRef.current,
    );
  }, [fullscreenTarget]);

  useEffect(() => {
    const target = fullscreenTarget();
    const observer = new MutationObserver(syncCinemaMode);
    if (target) observer.observe(target, { attributes: true, attributeFilter: ['class'] });
    document.addEventListener('fullscreenchange', syncCinemaMode);
    document.addEventListener('webkitfullscreenchange', syncCinemaMode);
    if (enabled && activeVideoRef.current) attachNativeVideoListeners(activeVideoRef.current);
    syncCinemaMode();

    return () => {
      observer.disconnect();
      document.removeEventListener('fullscreenchange', syncCinemaMode);
      document.removeEventListener('webkitfullscreenchange', syncCinemaMode);
      if (attachedVideoRef.current) {
        attachedVideoRef.current.removeEventListener('webkitbeginfullscreen', onNativeVideoFullscreenStart);
        attachedVideoRef.current.removeEventListener('webkitendfullscreen', onNativeVideoFullscreenEnd);
      }
      attachedVideoRef.current = null;
      nativeVideoFullscreenRef.current = false;
    };
  }, [
    activeVideoRef,
    attachNativeVideoListeners,
    enabled,
    fullscreenTarget,
    onNativeVideoFullscreenEnd,
    onNativeVideoFullscreenStart,
    syncCinemaMode,
  ]);

  useEffect(() => {
    const target = fullscreenTarget();
    if (!target) return;
    if (!theaterFallback) return;
    target.classList.add('is-theater');
    theaterClassOwnedRef.current = true;
    return () => {
      if (!theaterClassOwnedRef.current) return;
      target.classList.remove('is-theater');
      theaterClassOwnedRef.current = false;
    };
  }, [fullscreenTarget, theaterFallback]);

  useEffect(() => {
    if (!theaterFallback) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      disableTheater();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [disableTheater, theaterFallback]);

  const enterTheaterFallback = useCallback(() => {
    theaterRef.current = true;
    setTheaterFallback(true);
    setCinemaMode(true);
  }, []);

  const toggleCinemaMode = useCallback(async () => {
    const target = fullscreenTarget();
    if (!target) return;
    setCinemaError('');

    try {
      const webkitDocument = document as WebkitFullscreenDocument;
      const fullscreenElement = readFullscreenElement();
      const video = activeVideoRef.current as WebkitFullscreenVideo | null;
      const exitElementFullscreen =
        typeof document.exitFullscreen === 'function'
          ? document.exitFullscreen.bind(document)
          : typeof webkitDocument.webkitExitFullscreen === 'function'
            ? webkitDocument.webkitExitFullscreen.bind(document)
            : null;

      if (fullscreenElement === target) {
        if (!exitElementFullscreen) throw new Error('Fullscreen exit is unavailable.');
        await exitElementFullscreen();
        return;
      }

      if (nativeVideoFullscreenRef.current || (video && fullscreenElement === video)) {
        const exitNativeFullscreen =
          video && typeof video.webkitExitFullscreen === 'function'
            ? video.webkitExitFullscreen.bind(video)
            : exitElementFullscreen;
        if (!exitNativeFullscreen) throw new Error('Fullscreen exit is unavailable.');
        await exitNativeFullscreen();
        return;
      }

      if (theaterRef.current || target.classList.contains('is-theater')) {
        disableTheater();
        return;
      }

      if (!enabled) return;

      const webkitTarget = target as WebkitFullscreenElement;
      const enterElementFullscreen =
        typeof target.requestFullscreen === 'function'
          ? target.requestFullscreen.bind(target)
          : typeof webkitTarget.webkitRequestFullscreen === 'function'
            ? webkitTarget.webkitRequestFullscreen.bind(target)
            : null;
      if (enterElementFullscreen) {
        try {
          await enterElementFullscreen();
          return;
        } catch {
          // Permission or embedding restrictions can reject fullscreen; keep the in-page theater layout.
          enterTheaterFallback();
          return;
        }
      }

      if (
        video &&
        typeof video.webkitEnterFullscreen === 'function' &&
        video.webkitSupportsFullscreen !== false
      ) {
        attachNativeVideoListeners(video);
        video.webkitEnterFullscreen();
        return;
      }

      enterTheaterFallback();
    } catch {
      setCinemaError('Fullscreen mode could not change. Check your browser permissions and try again.');
    }
  }, [
    activeVideoRef,
    attachNativeVideoListeners,
    disableTheater,
    enabled,
    enterTheaterFallback,
    fullscreenTarget,
  ]);

  return { stageRef, cinemaMode, cinemaError, toggleCinemaMode };
}
