'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { getBufferingPausePolicy, onBufferingPausePolicyChanged, reportBufferingPause } from './room-buffering-pause-client';

const WAIT_BEFORE_PAUSE_MS = 2_500;

export function useRoomBufferingPause({ roomId, videoRef, sourceKey, revision, playing, available, providerBuffering }: {
  roomId: string;
  videoRef: RefObject<HTMLVideoElement | null>;
  sourceKey: string | null;
  revision: number;
  playing: boolean;
  available: boolean;
  providerBuffering?: boolean;
}) {
  const [policy, setPolicy] = useState<{ roomId: string; enabled: boolean } | null>(null);
  const reported = useRef<string | null>(null);

  useEffect(() => {
    if (!available) return;
    let active = true;
    let sequence = 0;
    const refresh = async () => {
      const request = ++sequence;
      try {
        const result = await getBufferingPausePolicy(roomId);
        if (active && request === sequence) setPolicy({ roomId, enabled: result.enabled });
      } catch {
        if (active && request === sequence) setPolicy(null);
      }
    };
    const whenVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    void refresh();
    const timer = window.setInterval(whenVisible, 30_000);
    const unsubscribe = onBufferingPausePolicyChanged(roomId, () => void refresh());
    window.addEventListener('focus', whenVisible);
    document.addEventListener('visibilitychange', whenVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      unsubscribe();
      window.removeEventListener('focus', whenVisible);
      document.removeEventListener('visibilitychange', whenVisible);
    };
  }, [available, roomId]);

  const enabled = available && policy?.roomId === roomId && policy.enabled;
  useEffect(() => {
    const video = videoRef.current;
    if (!enabled || !playing || (!video && !providerBuffering) || !sourceKey || revision < 1) return;
    const key = `${roomId}:${revision}:${sourceKey}`;
    let timer: number | null = null;
    const clear = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
    };
    const waiting = () => {
      if (timer !== null || reported.current === key || (!providerBuffering && (!video || video.paused || video.ended))) return;
      timer = window.setTimeout(() => {
        timer = null;
        if (!providerBuffering && (!video || video.paused || video.ended || video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA)) return;
        reported.current = key;
        void reportBufferingPause(roomId, revision).catch(() => {
          if (reported.current === key) reported.current = null;
        });
      }, WAIT_BEFORE_PAUSE_MS);
    };
    if (providerBuffering) {
      waiting();
      return clear;
    }
    if (!video) return;
    video.addEventListener('waiting', waiting);
    video.addEventListener('stalled', waiting);
    video.addEventListener('playing', clear);
    video.addEventListener('canplay', clear);
    video.addEventListener('pause', clear);
    if (!video.paused && video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) waiting();
    return () => {
      clear();
      video.removeEventListener('waiting', waiting);
      video.removeEventListener('stalled', waiting);
      video.removeEventListener('playing', clear);
      video.removeEventListener('canplay', clear);
      video.removeEventListener('pause', clear);
    };
  }, [enabled, playing, providerBuffering, revision, roomId, sourceKey, videoRef]);
}
