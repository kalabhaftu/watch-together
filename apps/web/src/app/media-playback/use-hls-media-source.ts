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
import { useAutomaticAudioFallback } from './use-automatic-audio-fallback';
import { firstPartyAudioSources, HlsAudioSourceSwitcher } from './hls-audio-source-switcher';

export type HlsQualitySupport = 'idle' | 'loading' | 'native' | 'hls' | 'unavailable';
export type WebHlsQualitySelection = HlsQualitySelection | 'audio-only';

export { isHlsMediaSourceUrl };

export function useHlsMediaSource({
  sourceUrl,
  enabled,
  videoRef,
  accountQualityMode,
  onPlaybackError,
  fallbackSourceUrl = null,
}: {
  sourceUrl: string | null;
  enabled: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  accountQualityMode: DataSaverMode;
  onPlaybackError(): void;
  fallbackSourceUrl?: string | null;
}): {
  qualityLevels: HlsQualityLevel[];
  currentLevelBitrateBps: number | null;
  qualityMode: WebHlsQualitySelection;
  qualitySupport: HlsQualitySupport;
  audioTracks: HlsAudioTrack[];
  selectedAudioTrackId: number | null;
  networkQualityCap: AdaptiveNetworkQualityCap | null;
  networkCapApplied: boolean;
  audioOnlyAvailable: boolean;
  automaticAudioFallback: boolean;
  setAutomaticAudioFallback(enabled: boolean): void;
  setQualityMode(mode: WebHlsQualitySelection): void;
  setAudioTrack(trackId: number): void;
  tryOriginalFallback(): boolean;
} {
  const networkEstimate = useBrowserNetworkEstimate(Boolean(enabled && sourceUrl && isHlsMediaSourceUrl(sourceUrl)));
  const preferAudioOnly = accountQualityMode === 'audio-only';
  const networkQualityCap = useMemo(() => readAdaptiveNetworkQualityCap(networkEstimate), [networkEstimate]);
  const onPlaybackErrorRef = useRef(onPlaybackError);
  onPlaybackErrorRef.current = onPlaybackError;
  const accountQualityModeRef = useRef(accountQualityMode);
  accountQualityModeRef.current = accountQualityMode;
  const hlsPlayerRef = useRef<Hls | null>(null);
  const qualityLevelsRef = useRef<HlsQualityLevel[]>([]);
  const audioTrackIdsRef = useRef<Set<number>>(new Set());
  const qualityModeRef = useRef<WebHlsQualitySelection>('account');
  const audioSourcesRef = useRef(new Map<number, string>());
  const switcherRef = useRef<HlsAudioSourceSwitcher | null>(null);
  const fallbackRef = useRef<(() => boolean) | null>(null);
  const tryOriginalFallback = useCallback(() => fallbackRef.current?.() ?? false, []);
  const selectedAudioRef = useRef<number | null>(null);
  const sourceUrlRef = useRef(sourceUrl);
  sourceUrlRef.current = sourceUrl;
  const networkQualityCapRef = useRef(networkQualityCap);
  networkQualityCapRef.current = networkQualityCap;
  const [qualityLevels, setQualityLevels] = useState<HlsQualityLevel[]>([]);
  const [currentLevelBitrateBps, setCurrentLevelBitrateBps] = useState<number | null>(null);
  const [qualityMode, setQualityModeState] = useState<WebHlsQualitySelection>('account');
  const [audioOnlyAvailable, setAudioOnlyAvailable] = useState(false);
  const [qualitySupport, setQualitySupport] = useState<HlsQualitySupport>('idle');
  const [audioTracks, setAudioTracks] = useState<HlsAudioTrack[]>([]);
  const [selectedAudioTrackId, setSelectedAudioTrackId] = useState<number | null>(null);

  const appliedAudioPreference = useRef(false);
  const audioPreferenceFailed = useRef(false);

  const setQualityMode = useCallback((mode: WebHlsQualitySelection, automatic = false) => {
    appliedAudioPreference.current = automatic;
    const previous = qualityModeRef.current;
    const player = hlsPlayerRef.current;
    const switcher = switcherRef.current;
    if (mode === 'audio-only') {
      const sources = audioSourcesRef.current;
      const url = sources.get(selectedAudioRef.current ?? -1) ?? sources.values().next().value;
      if (!url || !switcher || !sourceUrlRef.current) return;
      qualityModeRef.current = mode;
      setQualityModeState(mode);
      switcher.switchTo(url, () => {
        audioPreferenceFailed.current = true;
        qualityModeRef.current = 'account';
        setQualityModeState('account');
        if (sourceUrlRef.current) switcher.switchTo(sourceUrlRef.current, () => {
          if (!tryOriginalFallback()) onPlaybackErrorRef.current();
        });
      });
      return;
    }
    qualityModeRef.current = mode;
    setQualityModeState(mode);
    if (previous === 'audio-only' && switcher && sourceUrlRef.current) {
      switcher.switchTo(sourceUrlRef.current, () => {
        if (!tryOriginalFallback()) onPlaybackErrorRef.current();
      });
      return;
    }
    const effectiveMode = accountQualitySelection(mode, accountQualityModeRef.current);
    if (player) applyQualityMode(player, qualityLevelsRef.current, effectiveMode, networkQualityCapRef.current);
  }, [tryOriginalFallback]);

  useEffect(() => {
    audioPreferenceFailed.current = false;
  }, [accountQualityMode, sourceUrl]);

  useEffect(() => {
    if (preferAudioOnly && audioOnlyAvailable && qualityMode === 'account' && !audioPreferenceFailed.current) {
      setQualityMode('audio-only', true);
    } else if (!preferAudioOnly && appliedAudioPreference.current) {
      if (qualityModeRef.current === 'audio-only') setQualityMode('account');
      appliedAudioPreference.current = false;
    }
  }, [preferAudioOnly, audioOnlyAvailable, qualityMode, setQualityMode]);

  const setAudioTrack = useCallback((trackId: number) => {
    const player = hlsPlayerRef.current;
    if (!player || (trackId !== -1 && !audioTrackIdsRef.current.has(trackId))) return;
    if (qualityModeRef.current === 'audio-only') {
      const url = trackId === -1 ? audioSourcesRef.current.values().next().value : audioSourcesRef.current.get(trackId);
      if (!url || !switcherRef.current) return;
      selectedAudioRef.current = trackId === -1 ? null : trackId;
      setSelectedAudioTrackId(selectedAudioRef.current);
      const switcher = switcherRef.current;
      switcher.switchTo(url, () => {
        audioPreferenceFailed.current = true;
        qualityModeRef.current = 'account';
        setQualityModeState('account');
        if (sourceUrlRef.current) switcher.switchTo(sourceUrlRef.current, () => {
          if (!tryOriginalFallback()) onPlaybackErrorRef.current();
        });
      });
      return;
    }
    player.audioTrack = trackId;
    selectedAudioRef.current = trackId === -1 ? null : trackId;
    setSelectedAudioTrackId(trackId === -1 ? null : trackId);
  }, [tryOriginalFallback]);

  useEffect(() => {
    const player = hlsPlayerRef.current;
    if (!player || !qualityLevelsRef.current.length || qualityModeRef.current === 'audio-only') return;
    const effectiveMode = accountQualitySelection(qualityModeRef.current, accountQualityMode);
    applyQualityMode(player, qualityLevelsRef.current, effectiveMode, networkQualityCap);
  }, [accountQualityMode, networkQualityCap]);

  useEffect(() => {
    const video = videoRef.current;
    qualityModeRef.current = 'account';
    appliedAudioPreference.current = false;
    qualityLevelsRef.current = [];
    audioTrackIdsRef.current = new Set();
    audioSourcesRef.current = new Map();
    selectedAudioRef.current = null;
    setAudioOnlyAvailable(false);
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
    let usingOriginal = false;
    const fallback = () => {
      if (cancelled || usingOriginal || !fallbackSourceUrl) return false;
      usingOriginal = true;
      switcherRef.current?.dispose();
      switcherRef.current = null;
      hlsPlayerRef.current = null;
      hls?.destroy();
      hls = null;
      video.src = fallbackSourceUrl;
      nativeSourceAttached = true;
      video.load();
      qualityModeRef.current = 'account';
      setQualityModeState('account');
      setAudioOnlyAvailable(false);
      setAudioTracks([]);
      setSelectedAudioTrackId(null);
      setQualitySupport('unavailable');
      return true;
    };
    fallbackRef.current = fallback;
    const fatalError = () => {
      if (!fallback()) onPlaybackErrorRef.current();
    };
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
        if (cancelled || usingOriginal) return;

        if (Hls.isSupported()) {
          const player = new Hls();
          hls = player;
          hlsPlayerRef.current = player;
          switcherRef.current = new HlsAudioSourceSwitcher(player, video);
          let recoveredMediaError = false;
          const refreshAudioTracks = () => {
            if (cancelled || qualityModeRef.current === 'audio-only') return;
            audioSourcesRef.current = firstPartyAudioSources(sourceUrl, player.audioTracks);
            setAudioOnlyAvailable(audioSourcesRef.current.size > 0);
            const tracks = readHlsAudioTracks(player.audioTracks);
            audioTrackIdsRef.current = new Set(tracks.map((track) => track.id));
            setAudioTracks(tracks);
            const selectedTrackId = player.audioTrack;
            selectedAudioRef.current = audioTrackIdsRef.current.has(selectedTrackId) ? selectedTrackId : null;
            setSelectedAudioTrackId(audioTrackIdsRef.current.has(selectedTrackId) ? selectedTrackId : null);
          };
          const refreshSelectedAudioTrack = () => {
            if (cancelled || qualityModeRef.current === 'audio-only') return;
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
            if (qualityModeRef.current === 'audio-only') return;
            const previousAudio = selectedAudioRef.current;
            if (previousAudio !== null && player.audioTracks.some((track) => track.id === previousAudio)) {
              player.audioTrack = previousAudio;
            }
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
            if (qualityModeRef.current === 'audio-only' && switcherRef.current) {
              audioPreferenceFailed.current = true;
              qualityModeRef.current = 'account';
              setQualityModeState('account');
              switcherRef.current.switchTo(sourceUrl, fatalError);
              return;
            }
            if (error.type === Hls.ErrorTypes.MEDIA_ERROR && !recoveredMediaError) {
              recoveredMediaError = true;
              player.recoverMediaError();
              return;
            }
            if (!cancelled && !usingOriginal) {
              setQualitySupport('unavailable');
              fatalError();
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
          fatalError();
        }
      }).catch(() => {
        if (cancelled || usingOriginal) return;
        if (nativeHlsSupported) {
          attachNativeSource();
          setQualitySupport('native');
        } else {
          setQualitySupport('unavailable');
          fatalError();
        }
      });
    }

    return () => {
      cancelled = true;
      if (fallbackRef.current === fallback) fallbackRef.current = null;
      hlsPlayerRef.current = null;
      switcherRef.current?.dispose();
      switcherRef.current = null;
      hls?.destroy();
      if (nativeSourceAttached) {
        video.pause();
        video.removeAttribute('src');
        video.load();
      }
    };
  }, [enabled, fallbackSourceUrl, sourceUrl, videoRef]);

  const automaticAudio = useAutomaticAudioFallback({
    sourceUrl, available: audioOnlyAvailable, accountMode: accountQualityMode,
    qualityMode, network: networkEstimate, select: setQualityMode,
  });
  const selectQualityManually = useCallback((mode: WebHlsQualitySelection) => {
    automaticAudio.cancelForManualSelection();
    setQualityMode(mode);
  }, [automaticAudio.cancelForManualSelection, setQualityMode]);

  const effectiveMode = qualityMode === 'audio-only' ? null : accountQualitySelection(qualityMode, accountQualityMode);
  const networkCapApplied = effectiveMode !== null && networkCapTightensMode(effectiveMode, networkQualityCap);
  return {
    qualityLevels,
    currentLevelBitrateBps,
    qualityMode,
    qualitySupport,
    audioTracks,
    selectedAudioTrackId,
    networkQualityCap,
    networkCapApplied,
    audioOnlyAvailable,
    automaticAudioFallback: automaticAudio.enabled,
    setAutomaticAudioFallback: automaticAudio.changeEnabled,
    setQualityMode: selectQualityManually,
    setAudioTrack,
    tryOriginalFallback,
  };
}
