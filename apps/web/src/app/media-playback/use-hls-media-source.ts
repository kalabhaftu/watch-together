'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type Hls from 'hls.js';
import {
  accountQualitySelection,
  applyQualityMode,
  isHlsMediaSourceUrl,
  networkCapTightensMode,
  qualityLabel,
  readAdaptiveNetworkQualityCap,
  readHlsAudioTracks,
  type AdaptiveNetworkQualityCap,
  type HlsAudioTrack,
  type HlsQualityLevel,
  type HlsQualitySelection,
} from '../../../../../packages/contracts/hls-playback';
import type { DataSaverMode } from '../../../../../packages/contracts/account-settings';
import { useBrowserNetworkEstimate } from './use-browser-network-estimate';

export type HlsQualitySupport = 'idle' | 'loading' | 'native' | 'hls' | 'unavailable';

export { isHlsMediaSourceUrl };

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
  currentLevelBitrateBps: number | null;
  qualityMode: HlsQualitySelection;
  qualitySupport: HlsQualitySupport;
  audioTracks: HlsAudioTrack[];
  selectedAudioTrackId: number | null;
  networkQualityCap: AdaptiveNetworkQualityCap | null;
  networkCapApplied: boolean;
  setQualityMode(mode: HlsQualitySelection): void;
  setAudioTrack(trackId: number): void;
} {
  const networkEstimate = useBrowserNetworkEstimate();
  const networkQualityCap = useMemo(() => readAdaptiveNetworkQualityCap(networkEstimate), [networkEstimate]);
  const onPlaybackErrorRef = useRef(onPlaybackError);
  onPlaybackErrorRef.current = onPlaybackError;
  const accountQualityModeRef = useRef(accountQualityMode);
  accountQualityModeRef.current = accountQualityMode;
  const hlsPlayerRef = useRef<Hls | null>(null);
  const qualityLevelsRef = useRef<HlsQualityLevel[]>([]);
  const audioTrackIdsRef = useRef<Set<number>>(new Set());
  const qualityModeRef = useRef<HlsQualitySelection>('account');
  const networkQualityCapRef = useRef(networkQualityCap);
  networkQualityCapRef.current = networkQualityCap;
  const [qualityLevels, setQualityLevels] = useState<HlsQualityLevel[]>([]);
  const [currentLevelBitrateBps, setCurrentLevelBitrateBps] = useState<number | null>(null);
  const [qualityMode, setQualityModeState] = useState<HlsQualitySelection>('account');
  const [qualitySupport, setQualitySupport] = useState<HlsQualitySupport>('idle');
  const [audioTracks, setAudioTracks] = useState<HlsAudioTrack[]>([]);
  const [selectedAudioTrackId, setSelectedAudioTrackId] = useState<number | null>(null);

  const setQualityMode = useCallback((mode: HlsQualitySelection) => {
    qualityModeRef.current = mode;
    setQualityModeState(mode);
    const player = hlsPlayerRef.current;
    const effectiveMode = mode === 'account' ? accountQualityModeRef.current : mode;
    if (player) applyQualityMode(player, qualityLevelsRef.current, effectiveMode, networkQualityCapRef.current);
  }, []);

  const setAudioTrack = useCallback((trackId: number) => {
    const player = hlsPlayerRef.current;
    if (!player || (trackId !== -1 && !audioTrackIdsRef.current.has(trackId))) return;
    player.audioTrack = trackId;
    setSelectedAudioTrackId(trackId === -1 ? null : trackId);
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
    audioTrackIdsRef.current = new Set();
    hlsPlayerRef.current = null;
    setQualityLevels([]);
    setCurrentLevelBitrateBps(null);
    setQualityModeState('account');
    setAudioTracks([]);
    setSelectedAudioTrackId(null);
    if (!enabled || !sourceUrl || !video || !isHlsMediaSourceUrl(sourceUrl)) {
      setQualitySupport('idle');
      return;
    }

    let cancelled = false;
    let hls: Hls | null = null;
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
          const refreshAudioTracks = () => {
            if (cancelled) return;
            const tracks = readHlsAudioTracks(player.audioTracks);
            audioTrackIdsRef.current = new Set(tracks.map((track) => track.id));
            setAudioTracks(tracks);
            const selectedTrackId = player.audioTrack;
            setSelectedAudioTrackId(audioTrackIdsRef.current.has(selectedTrackId) ? selectedTrackId : null);
          };
          const refreshSelectedAudioTrack = () => {
            if (cancelled) return;
            const selectedTrackId = player.audioTrack;
            setSelectedAudioTrackId(audioTrackIdsRef.current.has(selectedTrackId) ? selectedTrackId : null);
          };
          player.on(Hls.Events.AUDIO_TRACKS_UPDATED, refreshAudioTracks);
          player.on(Hls.Events.AUDIO_TRACK_SWITCHED, refreshSelectedAudioTrack);
          player.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
            if (cancelled) return;
            const bitrate = player.levels[data.level]?.bitrate;
            setCurrentLevelBitrateBps(
              Number.isSafeInteger(bitrate) && bitrate !== undefined && bitrate > 0 ? bitrate : null,
            );
          });
          player.on(Hls.Events.MANIFEST_PARSED, () => {
            if (cancelled) return;
            refreshAudioTracks();
            const levels = player.levels.map((level, id) => ({
              id,
              height: level.height,
              bitrate: level.bitrate,
              label: qualityLabel(level.height, level.bitrate),
            }));
            qualityLevelsRef.current = levels;
            setQualityLevels(levels);
            const activeBitrate = player.levels[player.currentLevel]?.bitrate;
            setCurrentLevelBitrateBps(
              Number.isSafeInteger(activeBitrate) && activeBitrate !== undefined && activeBitrate > 0
                ? activeBitrate
                : null,
            );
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
  return {
    qualityLevels,
    currentLevelBitrateBps,
    qualityMode,
    qualitySupport,
    audioTracks,
    selectedAudioTrackId,
    networkQualityCap,
    networkCapApplied,
    setQualityMode,
    setAudioTrack,
  };
}
