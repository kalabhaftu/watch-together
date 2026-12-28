'use client';

import { useCallback, useEffect, useRef, type RefObject } from 'react';
import type { ClientTranscoder } from './client-transcoder';

/** Convert a selected local file only after native playback reports an unsupported format. */
export function useClientTranscodeFallback(
  videoRef: RefObject<HTMLVideoElement | null>,
  file: File | undefined,
  setMessage: (message: string) => void,
) {
  const active = useRef<ClientTranscoder | null>(null);
  const starting = useRef(false);
  const generation = useRef(0);

  useEffect(() => () => {
    generation.current += 1;
    starting.current = false;
    active.current?.stop();
    active.current = null;
  }, [file]);

  return useCallback(() => {
    const video = videoRef.current;
    if (!file || !video || active.current || starting.current || (video.error && ![3, 4].includes(video.error.code))) {
      return false;
    }
    const current = ++generation.current;
    starting.current = true;
    setMessage('Preparing a compatible local playback format…');
    void (async () => {
      try {
        const { ClientTranscoder, isClientTranscodeSupported } = await import('./client-transcoder');
        if (current !== generation.current) return;
        if (!isClientTranscodeSupported()) throw new Error('WebCodecs is unavailable.');
        const transcoder = new ClientTranscoder({
          source: file,
          video,
          startTime: Number.isFinite(video.currentTime) ? video.currentTime : 0,
          onError: () => {
            if (current !== generation.current) return;
            active.current?.stop();
            active.current = null;
            setMessage('This browser could not convert the selected video.');
          },
        });
        active.current = transcoder;
        await transcoder.start();
        if (current === generation.current) setMessage('');
      } catch {
        if (current !== generation.current) return;
        active.current?.stop();
        active.current = null;
        setMessage('This browser could not convert the selected video.');
      } finally {
        if (current === generation.current) starting.current = false;
      }
    })();
    return true;
  }, [file, setMessage, videoRef]);
}
