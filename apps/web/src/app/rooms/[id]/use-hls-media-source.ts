'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

export type HlsQualityMode = 'auto' | 'data-saver' | 'extreme' | `level:${number}`;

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

  if (mode === 'data-saver' || mode === 'extreme') {
    const maxHeight = mode === 'data-saver' ? 480 : 240;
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
  onPlaybackError,
}: {
  sourceUrl: string | null;
  enabled: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  onPlaybackError(): void;
}): {
  qualityLevels: HlsQualityLevel[];
  qualityMode: HlsQualityMode;
  qualitySupport: HlsQualitySupport;
  setQualityMode(mode: HlsQualityMode): void;
} {
  const onPlaybackErrorRef = useRef(onPlaybackError);
  onPlaybackErrorRef.current = onPlaybackError;
  const hlsPlayerRef = useRef<HlsQualityController | null>(null);
  const qualityLevelsRef = useRef<HlsQualityLevel[]>([]);
  const qualityModeRef = useRef<HlsQualityMode>('auto');
  const [qualityLevels, setQualityLevels] = useState<HlsQualityLevel[]>([]);
  const [qualityMode, setQualityModeState] = useState<HlsQualityMode>('auto');
  const [qualitySupport, setQualitySupport] = useState<HlsQualitySupport>('idle');

  const setQualityMode = useCallback((mode: HlsQualityMode) => {
    qualityModeRef.current = mode;
    setQualityModeState(mode);
    const player = hlsPlayerRef.current;
    if (player) applyQualityMode(player, qualityLevelsRef.current, mode);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    qualityModeRef.current = 'auto';
    qualityLevelsRef.current = [];
    hlsPlayerRef.current = null;
    setQualityLevels([]);
    setQualityModeState('auto');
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
            if (qualityModeRef.current !== 'auto') {
              applyQualityMode(player, levels, qualityModeRef.current);
            }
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
