'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { ClientTranscoder } from './client-transcoder';
import type { AudioTrackInfo } from './media-tracks';

type LocalAudioState = { phase: 'idle' | 'starting' | 'ready'; tracks: AudioTrackInfo[]; selectedId?: number; switching: boolean };
const EMPTY_AUDIO: LocalAudioState = { phase: 'idle', tracks: [], switching: false };

/** Convert a local file after a playback failure or an explicit audio-selection request. */
export function useClientTranscodeFallback(
  videoRef: RefObject<HTMLVideoElement | null>,
  file: File | undefined,
  setMessage: (message: string) => void,
) {
  const active = useRef<ClientTranscoder | null>(null);
  const starting = useRef(false);
  const generation = useRef(0);
  const switching = useRef(false);
  const [audio, setAudio] = useState<LocalAudioState>(EMPTY_AUDIO);

  useEffect(() => {
    setAudio(EMPTY_AUDIO);
    return () => {
      generation.current += 1;
      starting.current = false;
      switching.current = false;
      active.current?.stop();
      active.current = null;
    };
  }, [file]);

  const tryTranscode = useCallback(() => {
    const video = videoRef.current;
    if (!file || !video || active.current || starting.current || (video.error && ![3, 4].includes(video.error.code))) {
      return false;
    }
    const current = ++generation.current;
    starting.current = true;
    setAudio({ ...EMPTY_AUDIO, phase: 'starting' });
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
          onAudioTracks: (tracks, selectedId) => {
            if (current === generation.current) setAudio((previous) => ({ ...previous, tracks, selectedId }));
          },
          onError: () => {
            if (current !== generation.current) return;
            active.current?.stop();
            active.current = null;
            setAudio(EMPTY_AUDIO);
            setMessage('This browser could not convert the selected video.');
          },
        });
        active.current = transcoder;
        await transcoder.start();
        if (current === generation.current) {
          setAudio((previous) => ({ ...previous, phase: 'ready' }));
          setMessage('');
        }
      } catch {
        if (current !== generation.current) return;
        active.current?.stop();
        active.current = null;
        setAudio(EMPTY_AUDIO);
        setMessage('This browser could not convert the selected video.');
      } finally {
        if (current === generation.current) starting.current = false;
      }
    })();
    return true;
  }, [file, setMessage, videoRef]);

  const selectAudioTrack = useCallback(async (id: number) => {
    const transcoder = active.current;
    const current = generation.current;
    if (!transcoder || switching.current) return;
    switching.current = true;
    setAudio((previous) => ({ ...previous, switching: true }));
    try {
      await transcoder.selectAudioTrack(id);
    } catch {
      if (current === generation.current) setMessage('This browser could not play the selected audio track.');
    } finally {
      if (current === generation.current) {
        switching.current = false;
        setAudio((previous) => ({ ...previous, switching: false }));
      }
    }
  }, [setMessage]);

  return { tryTranscode, audio, selectAudioTrack };
}
