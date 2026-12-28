import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type Hls from 'hls.js';
import type { DataSaverMode } from '../../../packages/contracts/account-settings';
import {
  accountQualitySelection,
  applyQualityMode,
  networkCapTightensMode,
  qualityLabel,
  readAdaptiveNetworkQualityCap,
  readHlsAudioTracks,
  type AdaptiveNetworkQualityCap,
  type HlsAudioTrack,
  type HlsQualityLevel,
  type HlsQualitySelection,
} from '../../../packages/contracts/hls-playback';
import { useDesktopNetworkEstimate } from './useDesktopNetworkEstimate';
import { isDesktopHlsMediaSourceUrl, privateHlsAudioSources } from './desktop-hls-source';
import { HlsAudioSourceSwitcher } from '../../../packages/media-playback/hls-audio-source-switcher';

export type DesktopHlsQualitySupport = 'idle' | 'loading' | 'native' | 'hls' | 'unavailable';

type DesktopHlsMediaSourceOptions = {
  sourceUrl: string | null;
  enabled: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  accountQualityMode: DataSaverMode;
  onPlaybackError(): void;
};

export function useDesktopHlsMediaSource({
  sourceUrl,
  enabled,
  videoRef,
  accountQualityMode,
  onPlaybackError,
}: DesktopHlsMediaSourceOptions): {
  isHlsMediaSource: boolean;
  qualityLevels: HlsQualityLevel[];
  currentLevelBitrateBps: number | null;
  qualityMode: HlsQualitySelection;
  qualitySupport: DesktopHlsQualitySupport;
  networkQualityCap: AdaptiveNetworkQualityCap | null;
  networkCapApplied: boolean;
  audioTracks: HlsAudioTrack[];
  selectedAudioTrackId: number | null;
  audioOnlyAvailable: boolean;
  audioOnly: boolean;
  setAudioOnly(enabled: boolean): void;
  setQualityMode(mode: HlsQualitySelection): void;
  setAudioTrack(trackId: number): void;
} {
  const isHlsMediaSource = Boolean(sourceUrl && isDesktopHlsMediaSourceUrl(sourceUrl));
  const networkEstimate = useDesktopNetworkEstimate();
  const networkQualityCap = useMemo(() => readAdaptiveNetworkQualityCap(networkEstimate), [networkEstimate]);
  const onPlaybackErrorRef = useRef(onPlaybackError);
  onPlaybackErrorRef.current = onPlaybackError;
  const accountQualityModeRef = useRef(accountQualityMode);
  accountQualityModeRef.current = accountQualityMode;
  const networkQualityCapRef = useRef(networkQualityCap);
  networkQualityCapRef.current = networkQualityCap;
  const playerRef = useRef<Hls | null>(null);
  const switcherRef = useRef<HlsAudioSourceSwitcher | null>(null);
  const audioSourcesRef = useRef(new Map<number, string>());
  const audioOnlyRef = useRef(false);
  const selectedAudioRef = useRef<number | null>(null);
  const restoreAudioRef = useRef<number | null>(null);
  const sourceUrlRef = useRef(sourceUrl);
  sourceUrlRef.current = sourceUrl;
  const qualityLevelsRef = useRef<HlsQualityLevel[]>([]);
  const audioTrackIdsRef = useRef<Set<number>>(new Set());
  const qualityModeRef = useRef<HlsQualitySelection>('account');

  const [qualityLevels, setQualityLevels] = useState<HlsQualityLevel[]>([]);
  const [currentLevelBitrateBps, setCurrentLevelBitrateBps] = useState<number | null>(null);
  const [qualityMode, setQualityModeState] = useState<HlsQualitySelection>('account');
  const [qualitySupport, setQualitySupport] = useState<DesktopHlsQualitySupport>('idle');
  const [audioTracks, setAudioTracks] = useState<HlsAudioTrack[]>([]);
  const [selectedAudioTrackId, setSelectedAudioTrackId] = useState<number | null>(null);
  const [audioOnlyAvailable, setAudioOnlyAvailable] = useState(false);
  const [audioOnly, setAudioOnlyState] = useState(false);
  const [audioOnlyOverride, setAudioOnlyOverride] = useState<boolean | null>(null);
  const effectiveQualityMode = accountQualitySelection(qualityMode, accountQualityMode);
  const networkCapApplied = networkCapTightensMode(effectiveQualityMode, networkQualityCap);

  const returnToVideo = useCallback(() => {
    restoreAudioRef.current = selectedAudioRef.current;
    audioOnlyRef.current = false;
    setAudioOnlyState(false);
    if (sourceUrlRef.current && switcherRef.current) {
      switcherRef.current.switchTo(sourceUrlRef.current, () => onPlaybackErrorRef.current());
    }
  }, []);

  const handleAudioFailure = useCallback(() => {
    // Do not retry an unavailable audio stream on every preference refresh.
    setAudioOnlyOverride(false);
    returnToVideo();
  }, [returnToVideo]);

  const switchToAudio = useCallback(() => {
    if (audioOnlyRef.current) return;
    const url = audioSourcesRef.current.get(selectedAudioRef.current ?? -1) ?? audioSourcesRef.current.values().next().value;
    if (!url || !switcherRef.current) return;
    audioOnlyRef.current = true;
    setAudioOnlyState(true);
    switcherRef.current.switchTo(url, handleAudioFailure);
  }, [handleAudioFailure]);

  const setAudioOnly = useCallback((enabled: boolean) => {
    setAudioOnlyOverride(enabled);
  }, []);

  useEffect(() => {
    const useAudio = audioOnlyOverride ?? (qualityMode === 'account' && accountQualityMode === 'audio-only');
    if (useAudio && audioOnlyAvailable) switchToAudio();
    else if (!useAudio && audioOnlyRef.current) returnToVideo();
  }, [accountQualityMode, audioOnlyAvailable, audioOnlyOverride, qualityMode, returnToVideo, switchToAudio]);

  const setQualityMode = useCallback((mode: HlsQualitySelection) => {
    qualityModeRef.current = mode;
    setQualityModeState(mode);
    setAudioOnlyOverride(null);
    if (audioOnlyRef.current) { returnToVideo(); return; }
    const player = playerRef.current;
    const levels = qualityLevelsRef.current;
    if (player && levels.length > 0) {
      applyQualityMode(
        player,
        levels,
        accountQualitySelection(mode, accountQualityModeRef.current),
        networkQualityCapRef.current,
      );
    }
  }, [returnToVideo]);

  const setAudioTrack = useCallback((trackId: number) => {
    const player = playerRef.current;
    if (!player || (trackId !== -1 && !audioTrackIdsRef.current.has(trackId))) return;
    if (audioOnlyRef.current) {
      const url = trackId === -1 ? audioSourcesRef.current.values().next().value : audioSourcesRef.current.get(trackId);
      if (!url || !switcherRef.current) return;
      selectedAudioRef.current = trackId === -1 ? null : trackId;
      setSelectedAudioTrackId(selectedAudioRef.current);
      switcherRef.current.switchTo(url, handleAudioFailure);
      return;
    }
    player.audioTrack = trackId;
    selectedAudioRef.current = trackId === -1 ? null : trackId;
    setSelectedAudioTrackId(trackId === -1 ? null : trackId);
  }, [handleAudioFailure]);

  useEffect(() => {
    const player = playerRef.current;
    const levels = qualityLevelsRef.current;
    if (!player || levels.length === 0 || audioOnlyRef.current) return;
    const mode = accountQualitySelection(qualityModeRef.current, accountQualityMode);
    applyQualityMode(player, levels, mode, networkQualityCap);
  }, [accountQualityMode, networkQualityCap]);

  useEffect(() => {
    const video = videoRef.current;
    playerRef.current = null;
    qualityLevelsRef.current = [];
    audioTrackIdsRef.current = new Set();
    audioSourcesRef.current = new Map();
    audioOnlyRef.current = false;
    selectedAudioRef.current = null;
    restoreAudioRef.current = null;
    setAudioOnlyState(false);
    setAudioOnlyOverride(null);
    setAudioOnlyAvailable(false);
    qualityModeRef.current = 'account';
    setQualityLevels([]);
    setCurrentLevelBitrateBps(null);
    setQualityModeState('account');
    setAudioTracks([]);
    setSelectedAudioTrackId(null);

    if (!enabled || !sourceUrl || !video || !isDesktopHlsMediaSourceUrl(sourceUrl)) {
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
      setQualitySupport('native');
    };

    if (nativeHlsSupported && managedMediaSourceAvailable) {
      attachNativeSource();
    } else {
      void import('hls.js').then(({ default: HlsConstructor }) => {
        if (cancelled) return;

        if (HlsConstructor.isSupported()) {
          const player = new HlsConstructor();
          hls = player;
          playerRef.current = player;
          switcherRef.current = new HlsAudioSourceSwitcher(player, video);
          let recoveredMediaError = false;

          const refreshAudioTracks = () => {
            if (cancelled || audioOnlyRef.current) return;
            audioSourcesRef.current = privateHlsAudioSources(sourceUrl, player.audioTracks);
            setAudioOnlyAvailable(audioSourcesRef.current.size > 0);
            const tracks = readHlsAudioTracks(player.audioTracks);
            audioTrackIdsRef.current = new Set(tracks.map((track) => track.id));
            setAudioTracks(tracks);
            const selectedTrack = player.audioTrack;
            selectedAudioRef.current = audioTrackIdsRef.current.has(selectedTrack) ? selectedTrack : null;
            setSelectedAudioTrackId(selectedAudioRef.current);
          };

          const refreshQualityLevels = () => {
            if (cancelled || audioOnlyRef.current) return;
            const levels = player.levels.map((level, id) => ({
              id,
              height: level.height,
              bitrate: level.bitrate,
              label: qualityLabel(level.height, level.bitrate),
            }));
            qualityLevelsRef.current = levels;
            setQualityLevels(levels);
            if (levels.length > 0) {
              const mode = accountQualitySelection(qualityModeRef.current, accountQualityModeRef.current);
              applyQualityMode(player, levels, mode, networkQualityCapRef.current);
            }
          };

          const onAudioTrackSwitched = () => {
            if (cancelled || audioOnlyRef.current) return;
            const selectedTrack = player.audioTrack;
            selectedAudioRef.current = audioTrackIdsRef.current.has(selectedTrack) ? selectedTrack : null;
            setSelectedAudioTrackId(selectedAudioRef.current);
          };

          const onLevelSwitched = (_event: string, data: { level: number }) => {
            if (cancelled) return;
            const bitrate = player.levels[data.level]?.bitrate;
            setCurrentLevelBitrateBps(
              typeof bitrate === 'number' && Number.isFinite(bitrate) && bitrate > 0 ? bitrate : null,
            );
          };

          player.on(HlsConstructor.Events.AUDIO_TRACKS_UPDATED, refreshAudioTracks);
          player.on(HlsConstructor.Events.AUDIO_TRACK_SWITCHED, onAudioTrackSwitched);
          player.on(HlsConstructor.Events.LEVELS_UPDATED, refreshQualityLevels);
          player.on(HlsConstructor.Events.LEVEL_SWITCHED, onLevelSwitched);
          player.on(HlsConstructor.Events.MANIFEST_PARSED, () => {
            if (cancelled) return;
            const restoreTrack = restoreAudioRef.current;
            if (!audioOnlyRef.current && restoreTrack !== null) {
              if (player.audioTracks.some((track) => track.id === restoreTrack)) player.audioTrack = restoreTrack;
              restoreAudioRef.current = null;
            }
            refreshAudioTracks();
            refreshQualityLevels();
            setQualitySupport('hls');
          });
          player.on(HlsConstructor.Events.ERROR, (_event, error) => {
            if (cancelled || !error.fatal) return;
            if (audioOnlyRef.current) { handleAudioFailure(); return; }
            if (error.type === HlsConstructor.ErrorTypes.MEDIA_ERROR && !recoveredMediaError) {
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
        } else {
          setQualitySupport('unavailable');
          onPlaybackErrorRef.current();
        }
      }).catch(() => {
        if (cancelled) return;
        if (nativeHlsSupported) {
          attachNativeSource();
        } else {
          setQualitySupport('unavailable');
          onPlaybackErrorRef.current();
        }
      });
    }

    return () => {
      cancelled = true;
      playerRef.current = null;
      switcherRef.current?.dispose();
      switcherRef.current = null;
      hls?.destroy();
      video.pause();
      if (nativeSourceAttached || hls) {
        video.removeAttribute('src');
        video.load();
      }
    };
  }, [enabled, sourceUrl, videoRef, handleAudioFailure]);

  return {
    isHlsMediaSource,
    qualityLevels,
    currentLevelBitrateBps,
    qualityMode,
    qualitySupport,
    networkQualityCap,
    networkCapApplied,
    audioTracks,
    selectedAudioTrackId,
    audioOnlyAvailable,
    audioOnly,
    setAudioOnly,
    setQualityMode,
    setAudioTrack,
  };
}
