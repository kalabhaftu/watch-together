'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type shaka from 'shaka-player';
import { isDashMediaSourceUrl } from '../../../../../packages/contracts/dash-playback';
import type { DataSaverMode } from '../../../../../packages/contracts/account-settings';
import { readAdaptiveNetworkQualityCap } from '../../../../../packages/contracts/hls-playback';
import { dashAutomaticMaxHeight } from './dash-automatic-quality';
import { DashTrackSelection, EMPTY_DASH_TRACK_CHOICES, type DashTrackChoices } from './dash-track-selection';
import { useBrowserNetworkEstimate } from './use-browser-network-estimate';

export type DashMediaSourceStatus = 'idle' | 'loading' | 'ready' | 'unavailable';
export type DashMediaSource = DashTrackChoices & {
  status: DashMediaSourceStatus;
  selectQuality(id: number | null): void;
  selectAudio(id: number): void;
};

type DashState = DashTrackChoices & { sourceUrl: string | null; status: DashMediaSourceStatus };

// A player can take time to release its media element. Wait before reusing it for another DASH source.
const pendingTeardowns = new WeakMap<HTMLVideoElement, Promise<void>>();

export function useDashMediaSource({ sourceUrl, enabled, videoRef, onPlaybackError, accountQualityMode = 'auto' }: {
  sourceUrl: string | null;
  enabled: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  onPlaybackError(): void;
  accountQualityMode?: DataSaverMode;
}): DashMediaSource {
  const networkEstimate = useBrowserNetworkEstimate(Boolean(enabled && sourceUrl && isDashMediaSourceUrl(sourceUrl)));
  const maxHeight = dashAutomaticMaxHeight(accountQualityMode, readAdaptiveNetworkQualityCap(networkEstimate));
  const maxHeightRef = useRef(maxHeight);
  maxHeightRef.current = maxHeight;
  const errorCallback = useRef(onPlaybackError);
  errorCallback.current = onPlaybackError;
  const selectionRef = useRef<DashTrackSelection | null>(null);
  const [state, setState] = useState<DashState>({ sourceUrl: null, status: 'idle', ...EMPTY_DASH_TRACK_CHOICES });
  const selectQuality = useCallback((id: number | null) => selectionRef.current?.selectQuality(id), []);
  const selectAudio = useCallback((id: number) => selectionRef.current?.selectAudio(id), []);

  useEffect(() => {
    selectionRef.current?.setAutomaticMaxHeight(maxHeight);
  }, [maxHeight]);

  useEffect(() => {
    const video = videoRef.current;
    if (!enabled || !sourceUrl || !video || !isDashMediaSourceUrl(sourceUrl)) {
      setState({ sourceUrl: null, status: 'idle', ...EMPTY_DASH_TRACK_CHOICES });
      return;
    }

    let cancelled = false;
    let failed = false;
    let player: shaka.Player | null = null;
    let selection: DashTrackSelection | null = null;
    let disposal: Promise<void> | null = null;
    setState({ sourceUrl, status: 'loading', ...EMPTY_DASH_TRACK_CHOICES });

    const onError = (event: Event) => {
      const severity = (event as CustomEvent<{ severity?: number }>).detail?.severity;
      // Shaka can recover from severity 1 errors without interrupting playback.
      if (severity !== 1) fail();
    };

    function dispose(): Promise<void> {
      if (disposal) return disposal;
      if (!player) return Promise.resolve();
      selection?.dispose();
      if (selectionRef.current === selection) selectionRef.current = null;
      selection = null;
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
      setState({ sourceUrl, status: 'unavailable', ...EMPTY_DASH_TRACK_CHOICES });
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
        active.configure('abr.restrictions.maxHeight', maxHeightRef.current);
        active.addEventListener('error', onError);
        await active.attach(video!);
        if (cancelled || failed) return;
        await active.load(sourceUrl!);
        if (cancelled || failed) return;
        selection = new DashTrackSelection(active, (choices) => {
          if (!cancelled && !failed) setState({ sourceUrl, status: 'ready', ...choices });
        });
        selection.setAutomaticMaxHeight(maxHeightRef.current);
        selectionRef.current = selection;
        selection.start();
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

  const active = enabled && sourceUrl !== null && isDashMediaSourceUrl(sourceUrl);
  const visible = active && state.sourceUrl === sourceUrl ? state : {
    status: active ? 'loading' as const : 'idle' as const, ...EMPTY_DASH_TRACK_CHOICES,
  };
  return { status: visible.status, qualityLevels: visible.qualityLevels, selectedQualityId: visible.selectedQualityId,
    audioTracks: visible.audioTracks, selectedAudioId: visible.selectedAudioId, selectQuality, selectAudio };
}
