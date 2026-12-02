'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { DataSaverMode } from '../../auth-client';
import { useBrowserNetworkEstimate } from './use-browser-network-estimate';
import { readAdaptiveNetworkQualityCap, type AdaptiveNetworkQualityCap } from './network-quality-policy';

export type HlsQualityMode = DataSaverMode | `level:${number}`;
export type HlsQualitySelection = 'account' | HlsQualityMode;

export type HlsQualityLevel = {
  id: number;
  height: number;
  bitrate: number;
  label: string;
};

export type HlsQualitySupport = 'idle' | 'loading' | 'native' | 'hls' | 'unavailable';

type HlsQualityController = {
  currentLevel: number;
  autoLevelCapping: number;
};

function qualityLabel(height: number, bitrate: number): string {
  const resolution = height > 0 ? `${height}p` : 'Audio-only';
  let rate = '';
  if (bitrate > 0) {
    rate = bitrate >= 1_000_000
      ? `${(bitrate / 1_000_000).toFixed(1)} Mbps`
      : `${Math.round(bitrate / 1_000)} Kbps`;
  }
  return rate ? `${resolution} · ${rate}` : resolution;
}

function applyQualityMode(
  player: HlsQualityController,
  levels: HlsQualityLevel[],
  mode: HlsQualityMode,
  networkCap: AdaptiveNetworkQualityCap | null,
): void {
  if (mode === 'auto') {
    applyAutomaticLevelCap(player, levels, networkCap?.maxHeight ?? null);
    return;
  }

  if (mode === 'high') {
    player.autoLevelCapping = -1;
    player.currentLevel = levels.at(-1)?.id ?? -1;
    return;
  }

  if (mode === 'balanced' || mode === 'data-saver' || mode === 'extreme') {
    const modeMaxHeight = mode === 'balanced' ? 720 : mode === 'data-saver' ? 480 : 240;
    const maxHeight = networkCap ? Math.min(modeMaxHeight, networkCap.maxHeight) : modeMaxHeight;
    applyAutomaticLevelCap(player, levels, maxHeight);
    return;
  }

  const manualLevel = Number(mode.slice('level:'.length));
  if (Number.isInteger(manualLevel) && levels.some((level) => level.id === manualLevel)) {
    player.autoLevelCapping = -1;
    player.currentLevel = manualLevel;
  }
}

function applyAutomaticLevelCap(
  player: HlsQualityController,
  levels: HlsQualityLevel[],
  maxHeight: number | null,
): void {
  if (maxHeight === null) {
    player.autoLevelCapping = -1;
  } else {
    const cappedLevels = levels.filter((level) => level.height > 0 && level.height <= maxHeight);
    player.autoLevelCapping = cappedLevels.at(-1)?.id ?? levels[0]?.id ?? -1;
  }
  player.currentLevel = -1;
}

function networkCapTightensMode(mode: HlsQualityMode, networkCap: AdaptiveNetworkQualityCap | null): boolean {
  if (!networkCap || mode === 'high' || mode.startsWith('level:')) return false;
  if (mode === 'auto') return true;
  const modeMaxHeight = mode === 'balanced' ? 720 : mode === 'data-saver' ? 480 : 240;
  return networkCap.maxHeight < modeMaxHeight;
}

function accountQualitySelection(
  mode: HlsQualitySelection,
  accountMode: DataSaverMode,
): HlsQualityMode {
  return mode === 'account' ? accountMode : mode;
}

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
  accountQualityMode,
  onPlaybackError,
}: {
  sourceUrl: string | null;
  enabled: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  accountQualityMode: DataSaverMode;
  onPlaybackError(): void;
}): {
  qualityLevels: HlsQualityLevel[];
  qualityMode: HlsQualitySelection;
  qualitySupport: HlsQualitySupport;
  networkQualityCap: AdaptiveNetworkQualityCap | null;
  networkCapApplied: boolean;
  setQualityMode(mode: HlsQualitySelection): void;
} {
  const networkEstimate = useBrowserNetworkEstimate();
  const networkQualityCap = useMemo(() => readAdaptiveNetworkQualityCap(networkEstimate), [networkEstimate]);
  const onPlaybackErrorRef = useRef(onPlaybackError);
  onPlaybackErrorRef.current = onPlaybackError;
  const accountQualityModeRef = useRef(accountQualityMode);
  accountQualityModeRef.current = accountQualityMode;
  const hlsPlayerRef = useRef<HlsQualityController | null>(null);
  const qualityLevelsRef = useRef<HlsQualityLevel[]>([]);
  const qualityModeRef = useRef<HlsQualitySelection>('account');
  const networkQualityCapRef = useRef(networkQualityCap);
  networkQualityCapRef.current = networkQualityCap;
  const [qualityLevels, setQualityLevels] = useState<HlsQualityLevel[]>([]);
  const [qualityMode, setQualityModeState] = useState<HlsQualitySelection>('account');
  const [qualitySupport, setQualitySupport] = useState<HlsQualitySupport>('idle');

  const setQualityMode = useCallback((mode: HlsQualitySelection) => {
    qualityModeRef.current = mode;
    setQualityModeState(mode);
    const player = hlsPlayerRef.current;
    const effectiveMode = mode === 'account' ? accountQualityModeRef.current : mode;
    if (player) applyQualityMode(player, qualityLevelsRef.current, effectiveMode, networkQualityCapRef.current);
  }, []);

  useEffect(() => {
    const player = hlsPlayerRef.current;
    if (!player || !qualityLevelsRef.current.length) return;
    const effectiveMode = accountQualitySelection(qualityModeRef.current, accountQualityMode);
    applyQualityMode(player, qualityLevelsRef.current, effectiveMode, networkQualityCap);
  }, [accountQualityMode, networkQualityCap]);

  useEffect(() => {
    const video = videoRef.current;
    qualityModeRef.current = 'account';
    qualityLevelsRef.current = [];
    hlsPlayerRef.current = null;
    setQualityLevels([]);
    setQualityModeState('account');
    if (!enabled || !sourceUrl || !video || !isHlsMediaSourceUrl(sourceUrl)) {
      setQualitySupport('idle');
      return;
    }

    let cancelled = false;
    let hls: { destroy(): void } | null = null;
    let nativeSourceAttached = false;
    setQualitySupport('loading');
    const nativeHlsSupported = Boolean(video.canPlayType('application/vnd.apple.mpegurl'));
    const managedMediaSourceAvailable = 'ManagedMediaSource' in window;

    const attachNativeSource = () => {
      if (cancelled) return;
      video.src = sourceUrl;
      nativeSourceAttached = true;
    };

    if (nativeHlsSupported && managedMediaSourceAvailable) {
      attachNativeSource();
      setQualitySupport('native');
    } else {
      void import('hls.js').then(({ default: Hls }) => {
        if (cancelled) return;

        if (Hls.isSupported()) {
          const player = new Hls();
          hls = player;
          hlsPlayerRef.current = player;
          let recoveredMediaError = false;
          player.on(Hls.Events.MANIFEST_PARSED, () => {
            if (cancelled) return;
            const levels = player.levels.map((level, id) => ({
              id,
              height: level.height,
              bitrate: level.bitrate,
              label: qualityLabel(level.height, level.bitrate),
            }));
            qualityLevelsRef.current = levels;
            setQualityLevels(levels);
            setQualitySupport('hls');
            const effectiveMode = accountQualitySelection(qualityModeRef.current, accountQualityModeRef.current);
            applyQualityMode(player, levels, effectiveMode, networkQualityCapRef.current);
          });
          player.on(Hls.Events.ERROR, (_event, error) => {
            if (!error.fatal) return;
            if (error.type === Hls.ErrorTypes.MEDIA_ERROR && !recoveredMediaError) {
              recoveredMediaError = true;
              player.recoverMediaError();
              return;
            }
            if (!cancelled) {
              setQualitySupport('unavailable');
              onPlaybackErrorRef.current();
            }
          });
          player.attachMedia(video);
          player.loadSource(sourceUrl);
          return;
        }

        if (nativeHlsSupported) {
          attachNativeSource();
          setQualitySupport('native');
        } else {
          setQualitySupport('unavailable');
          onPlaybackErrorRef.current();
        }
      }).catch(() => {
        if (cancelled) return;
        if (nativeHlsSupported) {
          attachNativeSource();
          setQualitySupport('native');
        } else {
          setQualitySupport('unavailable');
          onPlaybackErrorRef.current();
        }
      });
    }

    return () => {
      cancelled = true;
      hlsPlayerRef.current = null;
      hls?.destroy();
      if (nativeSourceAttached) {
        video.pause();
        video.removeAttribute('src');
        video.load();
      }
    };
  }, [enabled, sourceUrl, videoRef]);

  const effectiveMode = accountQualitySelection(qualityMode, accountQualityMode);
  const networkCapApplied = networkCapTightensMode(effectiveMode, networkQualityCap);
  return { qualityLevels, qualityMode, qualitySupport, networkQualityCap, networkCapApplied, setQualityMode };
}
