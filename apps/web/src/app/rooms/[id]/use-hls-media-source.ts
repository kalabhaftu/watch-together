'use client';

import { useEffect, useRef, type RefObject } from 'react';

export function isHlsMediaSourceUrl(value: string): boolean {
  try {
    return new URL(value).pathname.toLowerCase().endsWith('.m3u8');
  } catch {
    return false;
  }
}

export function useHlsMediaSource({
  sourceUrl,
  enabled,
  videoRef,
  onPlaybackError,
}: {
  sourceUrl: string | null;
  enabled: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  onPlaybackError(): void;
}): void {
  const onPlaybackErrorRef = useRef(onPlaybackError);
  onPlaybackErrorRef.current = onPlaybackError;

  useEffect(() => {
    const video = videoRef.current;
    if (!enabled || !sourceUrl || !video || !isHlsMediaSourceUrl(sourceUrl)) return;

    let cancelled = false;
    let hls: { destroy(): void } | null = null;
    let nativeSourceAttached = false;
    const nativeHlsSupported = Boolean(video.canPlayType('application/vnd.apple.mpegurl'));
    const managedMediaSourceAvailable = 'ManagedMediaSource' in window;

    const attachNativeSource = () => {
      if (cancelled) return;
      video.src = sourceUrl;
      nativeSourceAttached = true;
    };

    if (nativeHlsSupported && managedMediaSourceAvailable) {
      attachNativeSource();
    } else {
      void import('hls.js').then(({ default: Hls }) => {
        if (cancelled) return;

        if (Hls.isSupported()) {
          const player = new Hls();
          hls = player;
          let recoveredMediaError = false;
          player.on(Hls.Events.ERROR, (_event, error) => {
            if (!error.fatal) return;
            if (error.type === Hls.ErrorTypes.MEDIA_ERROR && !recoveredMediaError) {
              recoveredMediaError = true;
              player.recoverMediaError();
              return;
            }
            if (!cancelled) onPlaybackErrorRef.current();
          });
          player.attachMedia(video);
          player.loadSource(sourceUrl);
          return;
        }

        if (nativeHlsSupported) attachNativeSource();
        else onPlaybackErrorRef.current();
      }).catch(() => {
        if (cancelled) return;
        if (nativeHlsSupported) attachNativeSource();
        else onPlaybackErrorRef.current();
      });
    }

    return () => {
      cancelled = true;
      hls?.destroy();
      if (nativeSourceAttached) {
        video.pause();
        video.removeAttribute('src');
        video.load();
      }
    };
  }, [enabled, sourceUrl, videoRef]);
}
