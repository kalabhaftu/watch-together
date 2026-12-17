'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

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
) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const nativeVideoFullscreenRef = useRef(false);
  const attachedVideoRef = useRef<HTMLVideoElement | null>(null);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [cinemaError, setCinemaError] = useState('');

  const syncCinemaMode = useCallback(() => {
    const stage = stageRef.current;
    setCinemaMode(
      (stage !== null && readFullscreenElement() === stage) || nativeVideoFullscreenRef.current,
    );
  }, []);

  const onNativeVideoFullscreenStart = useCallback(() => {
    nativeVideoFullscreenRef.current = true;
    setCinemaMode(true);
  }, []);

  const onNativeVideoFullscreenEnd = useCallback(() => {
    nativeVideoFullscreenRef.current = false;
    syncCinemaMode();
  }, [syncCinemaMode]);

  const attachNativeVideoListeners = useCallback((video: HTMLVideoElement) => {
    if (attachedVideoRef.current === video) return;
    if (attachedVideoRef.current) {
      attachedVideoRef.current.removeEventListener('webkitbeginfullscreen', onNativeVideoFullscreenStart);
      attachedVideoRef.current.removeEventListener('webkitendfullscreen', onNativeVideoFullscreenEnd);
    }
    attachedVideoRef.current = video;
    video.addEventListener('webkitbeginfullscreen', onNativeVideoFullscreenStart);
    video.addEventListener('webkitendfullscreen', onNativeVideoFullscreenEnd);
  }, [onNativeVideoFullscreenEnd, onNativeVideoFullscreenStart]);

  useEffect(() => {
    document.addEventListener('fullscreenchange', syncCinemaMode);
    document.addEventListener('webkitfullscreenchange', syncCinemaMode);
    if (enabled && activeVideoRef.current) attachNativeVideoListeners(activeVideoRef.current);
    syncCinemaMode();

    return () => {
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
    onNativeVideoFullscreenEnd,
    onNativeVideoFullscreenStart,
    syncCinemaMode,
  ]);

  const toggleCinemaMode = useCallback(async () => {
    const stage = stageRef.current;
    if (!stage) return;
    setCinemaError('');

    try {
      const webkitDocument = document as WebkitFullscreenDocument;
      const fullscreenElement = readFullscreenElement();
      const activeVideo = activeVideoRef.current;
      const video = activeVideo as WebkitFullscreenVideo | null;
      const exitElementFullscreen =
        typeof document.exitFullscreen === 'function'
          ? document.exitFullscreen.bind(document)
          : typeof webkitDocument.webkitExitFullscreen === 'function'
            ? webkitDocument.webkitExitFullscreen.bind(document)
            : null;

      if (fullscreenElement === stage) {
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

      if (!enabled) return;

      const webkitStage = stage as WebkitFullscreenElement;
      const enterElementFullscreen =
        typeof stage.requestFullscreen === 'function'
          ? stage.requestFullscreen.bind(stage)
          : typeof webkitStage.webkitRequestFullscreen === 'function'
            ? webkitStage.webkitRequestFullscreen.bind(stage)
            : null;
      if (enterElementFullscreen) {
        await enterElementFullscreen();
        return;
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

      setCinemaError('Fullscreen mode is unavailable in this browser.');
    } catch {
      setCinemaError('Fullscreen mode could not change. Check your browser permissions and try again.');
    }
  }, [activeVideoRef, attachNativeVideoListeners, enabled]);

  return { stageRef, cinemaMode, cinemaError, toggleCinemaMode };
}
