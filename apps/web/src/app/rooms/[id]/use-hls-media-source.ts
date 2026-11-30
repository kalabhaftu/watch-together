'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { DataSaverMode } from '../../auth-client';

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
): void {
  if (mode === 'auto') {
    player.autoLevelCapping = -1;
    player.currentLevel = -1;
    return;
  }

  if (mode === 'high') {
    player.autoLevelCapping = -1;
    player.currentLevel = levels.at(-1)?.id ?? -1;
    return;
  }

  if (mode === 'balanced' || mode === 'data-saver' || mode === 'extreme') {
    const maxHeight = mode === 'balanced' ? 720 : mode === 'data-saver' ? 480 : 240;
    const cappedLevels = levels.filter((level) => level.height > 0 && level.height <= maxHeight);
    const capIndex = cappedLevels.at(-1)?.id ?? levels[0]?.id ?? -1;
    player.autoLevelCapping = capIndex;
    player.currentLevel = -1;
    return;
  }

  const manualLevel = Number(mode.slice('level:'.length));
  if (Number.isInteger(manualLevel) && levels.some((level) => level.id === manualLevel)) {
    player.autoLevelCapping = -1;
    player.currentLevel = manualLevel;
  }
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
  setQualityMode(mode: HlsQualitySelection): void;
} {
  const onPlaybackErrorRef = useRef(onPlaybackError);
  onPlaybackErrorRef.current = onPlaybackError;
  const accountQualityModeRef = useRef(accountQualityMode);
  accountQualityModeRef.current = accountQualityMode;
  const hlsPlayerRef = useRef<HlsQualityController | null>(null);
  const qualityLevelsRef = useRef<HlsQualityLevel[]>([]);
  const qualityModeRef = useRef<HlsQualitySelection>('account');
  const [qualityLevels, setQualityLevels] = useState<HlsQualityLevel[]>([]);
  const [qualityMode, setQualityModeState] = useState<HlsQualitySelection>('account');
  const [qualitySupport, setQualitySupport] = useState<HlsQualitySupport>('idle');

  const setQualityMode = useCallback((mode: HlsQualitySelection) => {
    qualityModeRef.current = mode;
    setQualityModeState(mode);
    const player = hlsPlayerRef.current;
    const effectiveMode = mode === 'account' ? accountQualityModeRef.current : mode;
    if (player) applyQualityMode(player, qualityLevelsRef.current, effectiveMode);
  }, []);

  useEffect(() => {
    const player = hlsPlayerRef.current;
    if (!player || qualityModeRef.current !== 'account' || !qualityLevelsRef.current.length) return;
    applyQualityMode(player, qualityLevelsRef.current, accountQualityMode);
  }, [accountQualityMode]);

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
            const effectiveMode = qualityModeRef.current === 'account'
              ? accountQualityModeRef.current
              : qualityModeRef.current;
            applyQualityMode(player, levels, effectiveMode);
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

  return { qualityLevels, qualityMode, qualitySupport, setQualityMode };
}
