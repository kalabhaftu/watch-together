'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import type shaka from 'shaka-player';
import { isDashMediaSourceUrl } from '../../../../../packages/contracts/dash-playback';

export type DashMediaSourceStatus = 'idle' | 'loading' | 'ready' | 'unavailable';

// A player can take time to release its media element. Wait before reusing it for another DASH source.
const pendingTeardowns = new WeakMap<HTMLVideoElement, Promise<void>>();

export function useDashMediaSource({ sourceUrl, enabled, videoRef, onPlaybackError }: {
  sourceUrl: string | null;
  enabled: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  onPlaybackError(): void;
}): DashMediaSourceStatus {
  const errorCallback = useRef(onPlaybackError);
  errorCallback.current = onPlaybackError;
  const [status, setStatus] = useState<DashMediaSourceStatus>('idle');

  useEffect(() => {
    const video = videoRef.current;
    if (!enabled || !sourceUrl || !video || !isDashMediaSourceUrl(sourceUrl)) {
      setStatus('idle');
      return;
    }

    let cancelled = false;
    let failed = false;
    let player: shaka.Player | null = null;
    let disposal: Promise<void> | null = null;
    setStatus('loading');

    const onError = (event: Event) => {
      const severity = (event as CustomEvent<{ severity?: number }>).detail?.severity;
      // Shaka can recover from severity 1 errors without interrupting playback.
      if (severity !== 1) fail();
    };

    function dispose(): Promise<void> {
      if (disposal) return disposal;
      if (!player) return Promise.resolve();
      const current = player;
      player = null;
      current.removeEventListener('error', onError);
      try { disposal = current.destroy().catch(() => undefined); }
      catch { disposal = Promise.resolve(); }
      const pending = disposal;
      pendingTeardowns.set(video!, pending);
      void pending.then(() => {
        if (pendingTeardowns.get(video!) === pending) pendingTeardowns.delete(video!);
      });
      return pending;
    }

    function fail() {
      if (cancelled || failed) return;
      failed = true;
      setStatus('unavailable');
      void dispose();
      errorCallback.current();
    }

    async function start() {
      try {
        await pendingTeardowns.get(video!);
        if (cancelled) return;
        const { default: shaka } = await import('shaka-player');
        if (cancelled) return;
        shaka.polyfill.installAll();
        if (!shaka.Player.isBrowserSupported()) { fail(); return; }
        const active = new shaka.Player();
        player = active;
        active.addEventListener('error', onError);
        await active.attach(video!);
        if (cancelled || failed) return;
        await active.load(sourceUrl!);
        if (!cancelled && !failed) setStatus('ready');
      } catch {
        fail();
      }
    }

    void start();
    return () => {
      cancelled = true;
      void dispose();
    };
  }, [enabled, sourceUrl, videoRef]);

  return status;
}
