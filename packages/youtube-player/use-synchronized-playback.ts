'use client';

import { readYouTubeEmbedEligibility, youtubeVideoIdFromUrl } from '../contracts/youtube-playback';
import type { PlaybackSnapshot } from '../contracts/room-playback';
import { playbackPositionDrift } from '../contracts/playback-position';
import { mountYouTubeIframePlayer, type YouTubePlayerHandle } from './iframe-adapter';
import { YouTubeApiUnavailableError, type YouTubePlayer } from './iframe-api';

export type YouTubePlaybackPhase = 'off' | 'idle' | 'checking' | 'loading' | 'ready' | 'blocked' | 'error';
export type YouTubePlaybackCommand =
  | { command: 'play' | 'pause' }
  | { command: 'seek'; positionMs: number }
  | { command: 'rate'; playbackRate: number };

type UseYouTubePlaybackOptions = {
  videoId: string | null;
  playback: PlaybackSnapshot | null;
  getPlaybackSnapshot(): PlaybackSnapshot | null;
  getExpectedPositionSeconds(): number | null;
  checkEligibility(): Promise<unknown>;
  isOwner: boolean;
  nativeControls: boolean;
  notifyWhenUnqueuedEnded?: boolean;
  onOwnerCommand(command: YouTubePlaybackCommand): void;
  onOwnerEnded(durationSeconds: number): void;
};

type StateUpdater<T> = (next: T | ((current: T) => T)) => void;
type ReactHookRuntime = {
  useCallback<T extends (...arguments_: never[]) => unknown>(callback: T, dependencies: readonly unknown[]): T;
  useEffect(effect: () => void | (() => void), dependencies?: readonly unknown[]): void;
  useRef<T>(initialValue: T): { current: T };
  useState<T>(initialValue: T | (() => T)): [T, StateUpdater<T>];
};

function eligibilityMessage(reason: string): string {
  if (reason === 'made-for-kids') return 'Videos marked Made for Kids are not embedded here. Open the video on YouTube instead.';
  if (reason === 'embedding-disabled') return 'The video owner has disabled embedding. Open it on YouTube instead.';
  if (reason === 'video-unavailable') return 'This video is unavailable for embedding. Open it on YouTube instead.';
  if (reason === 'not-configured') return 'Official YouTube playback is not configured on this server. Open the video on YouTube instead.';
  return 'YouTube could not confirm whether this video can be embedded. Try again later or open it on YouTube.';
}

function playerErrorMessage(code: number): string {
  if (code === 101 || code === 150) return 'The video owner has disabled embedding. Open it on YouTube instead.';
  if (code === 153) return 'YouTube could not verify the page that opened this player. Check the page referrer policy or open it on YouTube.';
  return 'YouTube could not play this video in the embedded player. Open it on YouTube instead.';
}

function validRates(player: YouTubePlayer): number[] {
  try {
    return [...new Set(player.getAvailablePlaybackRates())]
      .filter((rate) => Number.isFinite(rate) && rate >= 0.25 && rate <= 2)
      .sort((left, right) => left - right);
  } catch {
    return [1];
  }
}

function sameRates(left: number[] | null, right: number[]): boolean {
  return left !== null && left.length === right.length && left.every((rate, index) => rate === right[index]);
}

function isNativePositionJump(
  position: number,
  previous: number | null,
  observedAt: number,
  wasPlaying: boolean,
  rate: number,
  loopDuration: number | null,
): boolean {
  if (previous === null) return false;
  const elapsed = (Date.now() - observedAt) / 1_000;
  // A backgrounded or suspended tab cannot reliably report when a jump occurred.
  if (elapsed < 0 || elapsed > 5) return false;
  const expected = previous + (wasPlaying ? elapsed * rate : 0);
  return Math.abs(playbackPositionDrift(position, expected, loopDuration)) > 2.5;
}

export function createYouTubePlaybackHook(react: ReactHookRuntime) {
  const { useCallback, useEffect, useRef, useState } = react;

  return function useYouTubePlayback({
    videoId,
    playback,
    getPlaybackSnapshot,
    getExpectedPositionSeconds,
    checkEligibility,
    isOwner,
    nativeControls,
    notifyWhenUnqueuedEnded = false,
    onOwnerCommand,
    onOwnerEnded,
    }: UseYouTubePlaybackOptions) {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const handleRef = useRef<YouTubePlayerHandle | null>(null);
    const playerRef = useRef<YouTubePlayer | null>(null);
    const abortRef = useRef<AbortController | null>(null);
    const generationRef = useRef(0);
    const visibleRef = useRef(false);
    const autoplayBlockedRef = useRef(false);
    const lastLoopRef = useRef(false);
    const waitingForPlaybackSinceRef = useRef<number | null>(null);
    const retriedStallRef = useRef(false);
    const lastEndedRevisionRef = useRef<number | null>(null);
    const programmaticRatesRef = useRef(new Set<number>());
    const programmaticSeekTargetRef = useRef<number | null>(null);
    const pendingLocalPlaybackRef = useRef<{ isPlaying: boolean; expiresAt: number } | null>(null);
    const localCatchUpUntilRef = useRef(0);
    const lastObservedPositionRef = useRef<number | null>(null);
    const lastObservedAtRef = useRef(0);
    const lastObservedPlayingRef = useRef(false);
    const hasSynchronizedRef = useRef(false);
    const playedRevisionRef = useRef<number | null>(null);
    const pendingNativeSeekRef = useRef<{ position: number; expiresAt: number } | null>(null);
    const lastTimePaintRef = useRef(0);
    const lastVolumeRef = useRef(1);
    const mutedIntentRef = useRef(false);
    const volumeMultiplierRef = useRef(1);
    const appliedVolumeRef = useRef<number | null>(null);
    const appliedVolumeAtRef = useRef(0);
    const latestRef = useRef({ getPlaybackSnapshot, getExpectedPositionSeconds, checkEligibility, isOwner, nativeControls, notifyWhenUnqueuedEnded, onOwnerCommand, onOwnerEnded });
    latestRef.current = { getPlaybackSnapshot, getExpectedPositionSeconds, checkEligibility, isOwner, nativeControls, notifyWhenUnqueuedEnded, onOwnerCommand, onOwnerEnded };

    const [phase, setPhase] = useState<YouTubePlaybackPhase>(videoId ? 'idle' : 'off');
    const [loadedVideoId, setLoadedVideoId] = useState<string | null>(null);
    const [synchronizedRevision, setSynchronizedRevision] = useState<number | null>(null);
    const [progressFlushSequence, setProgressFlushSequence] = useState(0);
    const [error, setError] = useState('');
    const [apiUnavailable, setApiUnavailable] = useState(false);
    const [autoplayBlocked, setAutoplayBlocked] = useState(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const [buffering, setBuffering] = useState<{ videoId: string; revision: number } | null>(null);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [volume, setVolume] = useState(1);
    const [volumeMuted, setVolumeMuted] = useState(false);
    const [playbackRates, setPlaybackRates] = useState<number[] | null>(null);
    const [rateWarning, setRateWarning] = useState('');

    const dispose = useCallback(() => {
      abortRef.current?.abort();
      abortRef.current = null;
      programmaticRatesRef.current.clear();
      handleRef.current?.destroy();
      handleRef.current = null;
      playerRef.current = null;
      autoplayBlockedRef.current = false;
      lastTimePaintRef.current = 0;
      hostRef.current?.replaceChildren();
      programmaticSeekTargetRef.current = null;
      lastObservedPositionRef.current = null;
      lastObservedAtRef.current = 0;
      lastObservedPlayingRef.current = false;
      hasSynchronizedRef.current = false;
      playedRevisionRef.current = null;
      pendingNativeSeekRef.current = null;
      pendingLocalPlaybackRef.current = null;
      localCatchUpUntilRef.current = 0;
      waitingForPlaybackSinceRef.current = null;
    }, []);

    const refreshPlayerReadouts = useCallback((player: YouTubePlayer) => {
      const now = Date.now();
      if (now - lastTimePaintRef.current >= 400) {
        lastTimePaintRef.current = now;
        const position = player.getCurrentTime();
        if (Number.isFinite(position) && position >= 0) {
          lastObservedPositionRef.current = position;
          lastObservedAtRef.current = now;
          lastObservedPlayingRef.current = player.getPlayerState() === 1;
          setCurrentTime(position);
        }
      }
      const playerDuration = player.getDuration();
      if (Number.isFinite(playerDuration) && playerDuration >= 0) setDuration(playerDuration);
      const rates = validRates(player);
      setPlaybackRates((current) => sameRates(current, rates) ? current : rates);
      try {
        const rawVolume = player.getVolume();
        if (!Number.isFinite(rawVolume)) return;
        const observed = Math.max(0, Math.min(100, rawVolume));
        const providerMuted = player.isMuted();
        const applied = appliedVolumeRef.current;
        // The iframe reports the attenuated output. Keep the user's intent
        // separately, and accept genuine changes from native YouTube controls.
        const pending = applied !== null && observed !== applied && Date.now() - appliedVolumeAtRef.current < 1_000;
        if (!pending) {
          if (applied === null || observed !== applied) {
            if (observed > 0) lastVolumeRef.current = observed / 100;
            mutedIntentRef.current = providerMuted || observed === 0;
            if (volumeMultiplierRef.current !== 1 && observed > 0) {
              const output = Math.round(lastVolumeRef.current * volumeMultiplierRef.current * 100);
              appliedVolumeRef.current = output;
              appliedVolumeAtRef.current = Date.now();
              player.setVolume(output);
            } else {
              appliedVolumeRef.current = observed;
            }
          } else {
            mutedIntentRef.current = providerMuted || (observed === 0 && lastVolumeRef.current === 0);
          }
          setVolume(mutedIntentRef.current ? 0 : lastVolumeRef.current);
          setVolumeMuted(mutedIntentRef.current);
        }
      } catch {
        // Keep the last usable volume state while the provider is reconnecting.
      }
    }, []);

    const failPlayer = useCallback((message: string) => {
      generationRef.current += 1;
      dispose();
      setPhase('error');
      setLoadedVideoId(null);
      setSynchronizedRevision(null);
      setError(message);
      setIsPlaying(false);
      setBuffering(null);
    }, [dispose]);

    const onStateChange = useCallback((player: YouTubePlayer, state: number, generation: number) => {
      if (generationRef.current !== generation) return;
      let observedPosition: number | null = null;
      let observedDuration: number | null = null;
      try {
        const position = player.getCurrentTime();
        if (Number.isFinite(position) && position >= 0) observedPosition = position;
        observedDuration = player.getDuration();
      } catch {
        // The provider may not have a position until the first frame is ready.
      }
      const previousPosition = lastObservedPositionRef.current;
      const programmaticTarget = programmaticSeekTargetRef.current;
      const programmaticSeek =
        observedPosition !== null && programmaticTarget !== null && Math.abs(observedPosition - programmaticTarget) < 2;
      if (programmaticSeek) programmaticSeekTargetRef.current = null;
      const options = latestRef.current;
      const snapshot = options.getPlaybackSnapshot();
      const matchingPlayback = snapshot?.isPlaying && snapshot.source.kind === 'url' && videoId &&
        youtubeVideoIdFromUrl(snapshot.source.url) === videoId ? snapshot : null;
      if (state === 1) playedRevisionRef.current = matchingPlayback?.revision ?? null;
      if (state === 0 || state === 2 || state === -1 || state === 5) playedRevisionRef.current = null;
      const bufferingRevision = state === 3 && hasSynchronizedRef.current && matchingPlayback &&
        playedRevisionRef.current === matchingPlayback.revision ? matchingPlayback.revision : null;
      setBuffering((current) => bufferingRevision !== null && videoId
        ? current?.videoId === videoId && current.revision === bufferingRevision ? current : { videoId, revision: bufferingRevision }
        : null);
      const pendingPlayback = pendingLocalPlaybackRef.current;
      const reportsPlaybackState = state === 1 || state === 2;
      const suppressOwnerPlaybackCommand = Boolean(
        reportsPlaybackState && pendingPlayback && pendingPlayback.expiresAt >= Date.now() &&
        pendingPlayback.isPlaying === (state === 1),
      );
      if (
        (state === 1 || state === 2) && hasSynchronizedRef.current && !programmaticSeek && programmaticTarget === null &&
        observedPosition !== null &&
        isNativePositionJump(observedPosition, previousPosition, lastObservedAtRef.current,
          lastObservedPlayingRef.current, snapshot?.playbackRate ?? 1, snapshot?.loop && snapshot.isPlaying ? observedDuration : null) &&
        options.isOwner && Date.now() >= localCatchUpUntilRef.current &&
        snapshot?.source.kind === 'url' &&
        videoId &&
        youtubeVideoIdFromUrl(snapshot.source.url) === videoId
      ) {
        // The IFrame API has no seek event; report a large native position jump.
        pendingNativeSeekRef.current = { position: observedPosition, expiresAt: Date.now() + 2_500 };
        options.onOwnerCommand({ command: 'seek', positionMs: Math.round(observedPosition * 1_000) });
      }
      refreshPlayerReadouts(player);
      setIsPlaying(state === 1);
      if (state === 1 || state === 3) waitingForPlaybackSinceRef.current = null;
      if (state === 0 || state === 2) {
        const position = player.getCurrentTime();
        if (Number.isFinite(position) && position >= 0) {
          lastObservedPositionRef.current = position;
          lastObservedAtRef.current = Date.now();
          lastObservedPlayingRef.current = false;
          setCurrentTime(position);
        }
        setProgressFlushSequence((current) => current + 1);
      }
      if (state === 1) {
        autoplayBlockedRef.current = false;
        lastEndedRevisionRef.current = null;
        setAutoplayBlocked(false);
      }
      if (!options.isOwner || !snapshot ||
        snapshot.source.kind !== 'url' || !videoId || youtubeVideoIdFromUrl(snapshot.source.url) !== videoId) return;
      if (Date.now() < localCatchUpUntilRef.current) {
        // A local seek near the end can coincide with the room actually ending.
        if (state === 0 && snapshot.isPlaying && !snapshot.loop && (snapshot.currentQueueItemId || options.notifyWhenUnqueuedEnded)) {
          const duration = player.getDuration();
          const roomPosition = options.getExpectedPositionSeconds();
          if (Number.isFinite(duration) && duration > 0 && roomPosition !== null && roomPosition >= duration - 0.1 &&
            lastEndedRevisionRef.current !== snapshot.revision) {
            lastEndedRevisionRef.current = snapshot.revision;
            options.onOwnerEnded(duration);
          }
        }
        return;
      }
      if (
        hasSynchronizedRef.current && programmaticTarget === null && !suppressOwnerPlaybackCommand &&
        !(state === 2 && waitingForPlaybackSinceRef.current !== null) &&
        (state === 1 || state === 2) && snapshot.isPlaying !== (state === 1)
      ) {
        pendingLocalPlaybackRef.current = { isPlaying: state === 1, expiresAt: Date.now() + 2_500 };
        options.onOwnerCommand({ command: state === 1 ? 'play' : 'pause' });
      }
      if (state === 0 && snapshot.isPlaying && !snapshot.loop && (snapshot.currentQueueItemId || options.notifyWhenUnqueuedEnded) &&
        lastEndedRevisionRef.current !== snapshot.revision) {
        lastEndedRevisionRef.current = snapshot.revision;
        options.onOwnerEnded(player.getDuration());
      }
    }, [refreshPlayerReadouts, videoId]);

    const synchronize = useCallback(() => {
      const player = playerRef.current;
      const snapshot = latestRef.current.getPlaybackSnapshot();
      if (!player || phase !== 'ready' || !videoId || loadedVideoId !== videoId || !snapshot || snapshot.source.kind !== 'url' || youtubeVideoIdFromUrl(snapshot.source.url) !== videoId) {
        setSynchronizedRevision(null);
        return;
      }
      const pendingLocalPlayback = pendingLocalPlaybackRef.current;
      const snapshotMatchesPending = Boolean(pendingLocalPlayback && snapshot.isPlaying === pendingLocalPlayback.isPlaying);
      if (pendingLocalPlayback && (snapshotMatchesPending || pendingLocalPlayback.expiresAt < Date.now())) {
        pendingLocalPlaybackRef.current = null;
      }
      const holdLocalPlayback = Boolean(pendingLocalPlaybackRef.current && pendingLocalPlaybackRef.current.expiresAt >= Date.now());

      const pendingNativeSeek = pendingNativeSeekRef.current;
      if (pendingNativeSeek) {
        const roomPosition = latestRef.current.getExpectedPositionSeconds() ?? snapshot.positionMs / 1_000;
        if (Math.abs(roomPosition - pendingNativeSeek.position) <= 2) {
          pendingNativeSeekRef.current = null;
        } else if (Date.now() < pendingNativeSeek.expiresAt) {
          setSynchronizedRevision(null);
          return;
        } else {
          pendingNativeSeekRef.current = null;
        }
      }

      try {
        const playerPosition = player.getCurrentTime();
        if (!Number.isFinite(playerPosition) || playerPosition < 0) {
          setSynchronizedRevision(null);
          return;
        }
        const previousPosition = lastObservedPositionRef.current;
        const programmaticTarget = programmaticSeekTargetRef.current;
        if (
          !pendingNativeSeekRef.current &&
          latestRef.current.isOwner && Date.now() >= localCatchUpUntilRef.current &&
          hasSynchronizedRef.current && programmaticTarget === null &&
          isNativePositionJump(playerPosition, previousPosition, lastObservedAtRef.current,
            lastObservedPlayingRef.current, snapshot.playbackRate, snapshot.loop && snapshot.isPlaying ? player.getDuration() : null)
        ) {
          // The IFrame API has no seek event while playback continues. Detect a native
          // YouTube seek from the sampled position before room drift correction snaps it back.
          pendingNativeSeekRef.current = { position: playerPosition, expiresAt: Date.now() + 2_500 };
          latestRef.current.onOwnerCommand({ command: 'seek', positionMs: Math.round(playerPosition * 1_000) });
          refreshPlayerReadouts(player);
          setSynchronizedRevision(null);
          return;
        }
        if (programmaticTarget !== null && Math.abs(playerPosition - programmaticTarget) < 2) {
          programmaticSeekTargetRef.current = null;
        }
        refreshPlayerReadouts(player);
        const currentState = player.getPlayerState();
        if (currentState === 1 && snapshot.isPlaying) playedRevisionRef.current = snapshot.revision;
        const playerDuration = player.getDuration();
        const rates = validRates(player);
        if (rates.length > 0) {
          const desiredRate = rates.includes(snapshot.playbackRate)
            ? snapshot.playbackRate
            : rates.includes(1) ? 1 : rates[0]!;
          if (player.getPlaybackRate() !== desiredRate) {
            programmaticRatesRef.current.add(desiredRate);
            player.setPlaybackRate(desiredRate);
          }
          setRateWarning(rates.includes(snapshot.playbackRate)
            ? ''
            : 'This video does not support the room playback speed; it is playing at the nearest supported speed.');
        }
        if (lastLoopRef.current !== snapshot.loop) {
          player.setLoop(snapshot.loop);
          lastLoopRef.current = snapshot.loop;
        }

        let target = latestRef.current.getExpectedPositionSeconds();
        if (target === null || !Number.isFinite(target)) target = snapshot.positionMs / 1_000;
        // Keep an ended iframe still while the room advances or pauses.
        if (currentState === 0 && snapshot.isPlaying && !snapshot.loop &&
            Number.isFinite(playerDuration) && playerDuration > 0 && target >= playerDuration - 0.25) {
          waitingForPlaybackSinceRef.current = null;
          return;
        }
        if (snapshot.loop && snapshot.isPlaying && Number.isFinite(playerDuration) && playerDuration > 0) target %= playerDuration;
        if (Number.isFinite(playerDuration) && playerDuration > 0) {
          target = Math.min(target, snapshot.isPlaying ? Math.max(0, playerDuration - 0.05) : playerDuration);
        }
        const drift = playbackPositionDrift(target, playerPosition, snapshot.loop && snapshot.isPlaying ? playerDuration : null);

        if (holdLocalPlayback) {
          // Wait for the room snapshot to confirm the local play/pause request
          // instead of enforcing the previous room state against the player.
          if (Number.isFinite(playerPosition) && playerPosition >= 0) setCurrentTime(playerPosition);
          setSynchronizedRevision(null);
          return;
        }
        if (!snapshot.isPlaying && currentState === 1) player.pauseVideo();
        // A moving seek target can restart buffering on every sync tick.
        // Apply the latest room position once YouTube has decoded a frame.
        if (currentState === 3 && snapshot.isPlaying) {
          setSynchronizedRevision(null);
          return;
        }
        if (Math.abs(drift) > (snapshot.isPlaying ? 1.25 : 0.05)) {
          setSynchronizedRevision(null);
          if (!snapshot.isPlaying) player.pauseVideo();
          programmaticSeekTargetRef.current = Math.max(0, target);
          player.seekTo(Math.max(0, target), true);
        } else {
          if (Number.isFinite(playerPosition) && playerPosition >= 0) setCurrentTime(playerPosition);
          hasSynchronizedRef.current = true;
          setSynchronizedRevision(snapshot.revision);
        }
        if (!snapshot.isPlaying) {
          waitingForPlaybackSinceRef.current = null;
        } else if (visibleRef.current && !autoplayBlockedRef.current && currentState !== 1 && currentState !== 3) {
          player.playVideo();
          const now = Date.now();
          if (waitingForPlaybackSinceRef.current === null) {
            waitingForPlaybackSinceRef.current = now;
          } else if (now - waitingForPlaybackSinceRef.current >= 3_500) {
            // Some browsers reject programmatic starts without firing the IFrame
            // API's autoplay callback. Offer an explicit start action after the
            // player has stayed not playing instead of leaving a silent frame.
            waitingForPlaybackSinceRef.current = null;
            autoplayBlockedRef.current = true;
            setAutoplayBlocked(true);
          }
        } else {
          waitingForPlaybackSinceRef.current = null;
        }
      } catch {
        setSynchronizedRevision(null);
        setError('The YouTube player stopped responding. Reload it or open the video on YouTube.');
      }
    }, [loadedVideoId, phase, refreshPlayerReadouts, videoId]);

    const load = useCallback(async () => {
      const currentPlayerReady = phase === 'ready' && loadedVideoId === videoId;
      if (!videoId || !hostRef.current || abortRef.current || phase === 'checking' || phase === 'loading' || currentPlayerReady) return;
      if (loadedVideoId !== null && loadedVideoId !== videoId) dispose();
      const generation = ++generationRef.current;
      const abortController = new AbortController();
      abortRef.current = abortController;
      setError('');
      setApiUnavailable(false);
      setAutoplayBlocked(false);
      setSynchronizedRevision(null);
      setPhase('checking');

      try {
        const result = await latestRef.current.checkEligibility();
        if (generationRef.current !== generation || abortController.signal.aborted) return;
        const eligibility = readYouTubeEmbedEligibility(result);
        if (!eligibility) throw new Error('The YouTube eligibility response was unexpected.');
        if (eligibility.status !== 'allowed') {
          abortRef.current = null;
          setPhase(eligibility.status === 'blocked' ? 'blocked' : 'error');
          setError(eligibilityMessage(eligibility.reason));
          return;
        }

        setPhase('loading');
        setLoadedVideoId(videoId);
        const initialSnapshot = latestRef.current.getPlaybackSnapshot();
        lastLoopRef.current = initialSnapshot?.loop ?? false;
        const host = hostRef.current;
        if (!host) throw new Error('The YouTube player area is unavailable.');
        const handle = await mountYouTubeIframePlayer(
          host,
          videoId,
          lastLoopRef.current,
          latestRef.current.nativeControls,
          abortController.signal,
          {
          onReady: (player) => {
            if (generationRef.current !== generation || abortController.signal.aborted) return;
            playerRef.current = player;
            // Some embeds signal ready before timeline/volume methods work.
            // The synchronization interval reads them again once available.
            try { refreshPlayerReadouts(player); } catch { /* Still initializing. */ }
          },
          onStateChange: (player, state) => onStateChange(player, state, generation),
          onPlaybackRateChange: (player, rate) => {
            if (generationRef.current !== generation) return;
            refreshPlayerReadouts(player);
            if (programmaticRatesRef.current.delete(rate)) return;
            const options = latestRef.current;
            const snapshot = options.getPlaybackSnapshot();
            if (options.isOwner && Date.now() >= localCatchUpUntilRef.current &&
              Number.isFinite(rate) && snapshot?.playbackRate !== rate) {
              options.onOwnerCommand({ command: 'rate', playbackRate: rate });
            }
          },
          onAutoplayBlocked: () => {
            if (generationRef.current !== generation) return;
            autoplayBlockedRef.current = true;
            setAutoplayBlocked(true);
          },
          onError: (code) => {
            if (generationRef.current === generation) failPlayer(playerErrorMessage(code));
          },
          },
        );
        if (generationRef.current !== generation || abortController.signal.aborted) {
          handle.destroy();
          return;
        }
        handleRef.current = handle;
        playerRef.current = handle.player;
        setPhase('ready');
        setError('');
      } catch (cause) {
        if (generationRef.current !== generation || abortController.signal.aborted) return;
        setPhase('error');
        setApiUnavailable(cause instanceof YouTubeApiUnavailableError);
        setLoadedVideoId(null);
        setSynchronizedRevision(null);
        setError(cause instanceof Error ? cause.message : 'YouTube could not load this video.');
        dispose();
      }
    }, [dispose, failPlayer, loadedVideoId, onStateChange, phase, refreshPlayerReadouts, videoId]);

    const startPlayback = useCallback(() => {
      const player = playerRef.current;
      if (!player) return;
      autoplayBlockedRef.current = false;
      setAutoplayBlocked(false);
      try { player.playVideo(); } catch { setAutoplayBlocked(true); }
    }, []);

    const togglePlayback = useCallback((): boolean | null => {
      const player = playerRef.current;
      if (!player || phase !== 'ready') return null;
      const currentState = player.getPlayerState();
      const shouldPlay = currentState !== 1 && currentState !== 3;
      pendingLocalPlaybackRef.current = { isPlaying: shouldPlay, expiresAt: Date.now() + 2_500 };
      if (shouldPlay) startPlayback();
      else {
        player.pauseVideo();
        setIsPlaying(false);
      }
      return shouldPlay;
    }, [phase, startPlayback]);

    const changeVolume = useCallback((next: number) => {
      const normalized = Number.isFinite(next) ? Math.max(0, Math.min(1, next)) : 0;
      const player = playerRef.current;
      if (normalized > 0) lastVolumeRef.current = normalized;
      mutedIntentRef.current = normalized === 0;
      if (player) {
        const output = Math.round(lastVolumeRef.current * volumeMultiplierRef.current * 100);
        appliedVolumeRef.current = output;
        appliedVolumeAtRef.current = Date.now();
        player.setVolume(output);
        if (normalized === 0) player.mute();
        else player.unMute();
      }
      setVolume(normalized);
      setVolumeMuted(normalized === 0);
    }, []);

    const toggleVolumeMute = useCallback(() => {
      const player = playerRef.current;
      if (mutedIntentRef.current) {
        const next = lastVolumeRef.current || 1;
        if (player) {
          const output = Math.round(next * volumeMultiplierRef.current * 100);
          appliedVolumeRef.current = output;
          appliedVolumeAtRef.current = Date.now();
          player.setVolume(output);
          player.unMute();
        }
        mutedIntentRef.current = false;
        setVolume(next);
        setVolumeMuted(false);
      } else {
        player?.mute();
        mutedIntentRef.current = true;
        setVolume(0);
        setVolumeMuted(true);
      }
    }, []);

    const setPlaybackVolumeMultiplier = useCallback((multiplier: number) => {
      const next = Number.isFinite(multiplier) ? Math.max(0, Math.min(1, multiplier)) : 1;
      volumeMultiplierRef.current = next;
      const player = playerRef.current;
      if (!player) return;
      try {
        const output = Math.round(lastVolumeRef.current * next * 100);
        appliedVolumeRef.current = output;
        appliedVolumeAtRef.current = Date.now();
        player.setVolume(output);
      } catch {
        // The provider may be disposing or reconnecting.
      }
    }, []);

    const unload = useCallback(() => {
      generationRef.current += 1;
      dispose();
      lastEndedRevisionRef.current = null;
      programmaticRatesRef.current.clear();
      autoplayBlockedRef.current = false;
      waitingForPlaybackSinceRef.current = null;
      setPhase(videoId ? 'idle' : 'off');
      setLoadedVideoId(null);
      setSynchronizedRevision(null);
      setError('');
      setAutoplayBlocked(false);
      setIsPlaying(false);
      setBuffering(null);
      setProgressFlushSequence(0);
      setCurrentTime(0);
      setDuration(0);
      setVolume(1);
      setVolumeMuted(false);
      lastVolumeRef.current = 1;
      mutedIntentRef.current = false;
      appliedVolumeRef.current = null;
      setPlaybackRates(null);
      setRateWarning('');
    }, [dispose, videoId]);

    const reload = useCallback(() => {
      const expectedPosition = latestRef.current.getExpectedPositionSeconds();
      generationRef.current += 1;
      dispose();
      lastEndedRevisionRef.current = null;
      programmaticRatesRef.current.clear();
      autoplayBlockedRef.current = false;
      setPhase(videoId ? 'idle' : 'off');
      setLoadedVideoId(null);
      setSynchronizedRevision(null);
      setError('');
      setAutoplayBlocked(false);
      setIsPlaying(false);
      setBuffering(null);
      if (expectedPosition !== null && Number.isFinite(expectedPosition)) setCurrentTime(Math.max(0, expectedPosition));
      setProgressFlushSequence(0);
    }, [dispose, videoId]);

    const seek = useCallback((seconds: number, allowSeekAhead: boolean) => {
      const position = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
      setCurrentTime(position);
      try {
        programmaticSeekTargetRef.current = position;
        playerRef.current?.seekTo(position, allowSeekAhead);
      } catch {
        setError('The YouTube player could not seek to that position.');
      }
    }, []);

    const retrySynchronization = useCallback(() => {
      setError('');
      synchronize();
    }, [synchronize]);

    const catchUpLocally = useCallback((): boolean => {
      const player = playerRef.current;
      const snapshot = latestRef.current.getPlaybackSnapshot();
      if (!player || phase !== 'ready' || !videoId || loadedVideoId !== videoId ||
        !snapshot || snapshot.source.kind !== 'url' || youtubeVideoIdFromUrl(snapshot.source.url) !== videoId) return false;
      try {
        let target = latestRef.current.getExpectedPositionSeconds() ?? snapshot.positionMs / 1_000;
        if (!Number.isFinite(target)) return false;
        target = Math.max(0, target);
        const duration = player.getDuration();
        const state = player.getPlayerState();
        // The iframe API does not expose seekable ranges. Wait for a loaded
        // timeline before requesting a seek, including for live streams.
        if (!Number.isFinite(duration) || duration <= 0 || ![0, 1, 2, 5].includes(state)) return false;
        if (snapshot.loop && snapshot.isPlaying) target %= duration;
        target = Math.min(target, snapshot.isPlaying ? Math.max(0, duration - 0.05) : duration);
        // Provider events caused by this local correction must not become room commands.
        localCatchUpUntilRef.current = Date.now() + 2_500;
        pendingNativeSeekRef.current = null;
        programmaticSeekTargetRef.current = target;
        setCurrentTime(target);
        player.seekTo(target, true);
        if (snapshot.isPlaying) {
          autoplayBlockedRef.current = false;
          setAutoplayBlocked(false);
          player.playVideo();
        } else {
          player.pauseVideo();
        }
        setError('');
        return true;
      } catch {
        setError('The YouTube player could not catch up to the room position.');
        return false;
      }
    }, [loadedVideoId, phase, videoId]);

    useEffect(() => {
      generationRef.current += 1;
      dispose();
      retriedStallRef.current = false;
      lastEndedRevisionRef.current = null;
      programmaticRatesRef.current.clear();
      waitingForPlaybackSinceRef.current = null;
      setPhase(videoId ? 'idle' : 'off');
      setLoadedVideoId(null);
      setSynchronizedRevision(null);
      setError('');
      setAutoplayBlocked(false);
      setIsPlaying(false);
      setBuffering(null);
      setCurrentTime(0);
      setDuration(0);
      setVolume(1);
      setVolumeMuted(false);
      lastVolumeRef.current = 1;
      mutedIntentRef.current = false;
      appliedVolumeRef.current = null;
      setPlaybackRates(null);
      setRateWarning('');
      setProgressFlushSequence(0);
      return () => {
        generationRef.current += 1;
        dispose();
      };
    }, [dispose, nativeControls, playback?.currentQueueItemId, videoId]);

    useEffect(() => {
      if (phase !== 'ready' || !playback?.isPlaying || autoplayBlocked) return;
      const generation = generationRef.current;
      let previous = -1;
      let stalledSince = performance.now();
      const timer = window.setInterval(() => {
        const player = playerRef.current;
        if (generation !== generationRef.current || !player) return;
        const now = performance.now();
        if (!visibleRef.current || document.hidden || autoplayBlockedRef.current || pendingLocalPlaybackRef.current) {
          stalledSince = now;
          return;
        }
        try {
          const position = player.getCurrentTime();
          const state = player.getPlayerState();
          if (state === 0 || (state === 1 && Number.isFinite(position) && position !== previous)) {
            stalledSince = now;
          }
          previous = position;
        } catch { /* A nonresponsive iframe also needs recovery. */ }
        if (now - stalledSince < 12_000) return;
        if (retriedStallRef.current) {
          failPlayer('YouTube stopped responding. Try again or open this video on YouTube.');
        } else {
          retriedStallRef.current = true;
          reload();
        }
      }, 2_000);
      return () => window.clearInterval(timer);
    }, [autoplayBlocked, failPlayer, phase, playback?.isPlaying, reload]);

    useEffect(() => {
      if (!rateWarning) return;
      const timer = window.setTimeout(() => setRateWarning(''), 8_000);
      return () => window.clearTimeout(timer);
    }, [rateWarning]);

    useEffect(() => {
      if (phase !== 'ready' || !hostRef.current || typeof IntersectionObserver === 'undefined') {
        visibleRef.current = false;
        return;
      }
      const observer = new IntersectionObserver((entries) => {
        const entry = entries[0];
        visibleRef.current = Boolean(entry?.isIntersecting && entry.intersectionRatio > 0.5);
        if (visibleRef.current) synchronize();
      }, { threshold: [0, 0.5, 1] });
      observer.observe(hostRef.current);
      return () => {
        observer.disconnect();
        visibleRef.current = false;
      };
    }, [phase, synchronize]);

    useEffect(() => {
      if (phase !== 'ready') return;
      synchronize();
      const timer = window.setInterval(synchronize, 1_500);
      const onVisible = () => {
        if (document.visibilityState === 'visible') synchronize();
      };
      document.addEventListener('visibilitychange', onVisible);
      return () => {
        window.clearInterval(timer);
        document.removeEventListener('visibilitychange', onVisible);
      };
    }, [phase, playback?.isPlaying, playback?.loop, playback?.playbackRate, playback?.positionMs, playback?.revision, synchronize]);

    const isSynchronized = phase === 'ready' && loadedVideoId === videoId &&
      synchronizedRevision !== null && synchronizedRevision === playback?.revision;

    return {
      hostRef,
      phase,
      loadedVideoId,
      isSynchronized,
      progressFlushSequence,
      error,
      apiUnavailable,
      autoplayBlocked,
      isPlaying,
      bufferingRevision: phase === 'ready' && loadedVideoId === videoId && buffering?.videoId === videoId &&
        buffering.revision === playback?.revision && playback?.isPlaying ? buffering.revision : null,
      currentTime,
      duration,
      volume,
      volumeMuted,
      playbackRates,
      rateWarning,
      load,
      previewSeek: (seconds: number) => seek(seconds, false),
      seek: (seconds: number) => seek(seconds, true),
      startPlayback,
      togglePlayback,
      changeVolume,
      toggleVolumeMute,
      setPlaybackVolumeMultiplier,
      retrySynchronization,
      catchUpLocally,
      reload,
      unload,
    };
  };
}
