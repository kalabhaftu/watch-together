'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  Room,
  RoomEvent,
  Track,
  VideoPresets,
  VideoQuality,
  type RemoteAudioTrack,
  type RemoteTrack,
  type RemoteTrackPublication,
  type RemoteVideoTrack,
} from 'livekit-client';
import type { RoomScreenShareQualityProfile } from './communication/room-screen-share-quality-policy';
import { requestPlaybackStreamSession, stopPlaybackStream, type PlaybackStreamRole } from './playback-stream-client';
import { readHostStreamingIntent, rememberHostStreamingIntent } from './playback-stream-intent';
import { useAutoDismiss } from './use-auto-dismiss';

export type RoomPlaybackStreamPhase = 'off' | 'connecting' | 'publishing' | 'streaming' | 'connected' | 'error';

// Leaving a room (SPA navigation) keeps the server stream session long enough
// for a remount to resume it. A real page refresh never runs this timer.
const PUBLISHER_STOP_GRACE_MS = 8_000;
const pendingPublisherStops = new Map<string, number>();

function streamIntentKey(roomId: string, sourceFingerprint: string): string {
  return `${roomId}:${sourceFingerprint}`;
}

function cancelPendingPublisherStop(roomId: string, sourceFingerprint: string): void {
  if (typeof window === 'undefined') return;
  const key = streamIntentKey(roomId, sourceFingerprint);
  const timer = pendingPublisherStops.get(key);
  if (timer === undefined) return;
  window.clearTimeout(timer);
  pendingPublisherStops.delete(key);
}

function schedulePublisherStop(roomId: string, sourceFingerprint: string, streamSessionId: string): void {
  if (typeof window === 'undefined') return;
  cancelPendingPublisherStop(roomId, sourceFingerprint);
  const key = streamIntentKey(roomId, sourceFingerprint);
  const timer = window.setTimeout(() => {
    pendingPublisherStops.delete(key);
    void stopPlaybackStream(roomId, sourceFingerprint, streamSessionId).catch(() => {});
  }, PUBLISHER_STOP_GRACE_MS);
  pendingPublisherStops.set(key, timer);
}

type ActivePlaybackStream = {
  room: Room;
  roomId: string;
  role: PlaybackStreamRole;
  sourceFingerprint: string;
  streamSessionId: string;
  previousStreamSessionId: string | null;
  streamSessionObserved: boolean;
  capturedTracks: MediaStreamTrack[];
  publishedTracks: MediaStreamTrack[];
  endedListeners: Map<MediaStreamTrack, () => void>;
  stopRequested: boolean;
  onDisconnected: () => void;
  onTrackSubscribed: (track: RemoteTrack) => void;
  onTrackUnsubscribed: (track: RemoteTrack) => void;
};

type RoomPlaybackStreamOptions = {
  roomId: string;
  sourceFingerprint: string | null;
  streamSessionId: string | null;
  isOwner: boolean;
  localSourceLoaded: boolean;
  streamProfile: RoomScreenShareQualityProfile;
  videoRef: RefObject<HTMLVideoElement | null>;
  setUsingHostPlayback(enabled: boolean): void;
};

type CapturableVideo = HTMLVideoElement & {
  captureStream?: () => MediaStream;
  mozCaptureStream?: () => MediaStream;
};

function readCapturedMediaTracks(video: HTMLVideoElement): MediaStreamTrack[] {
  const captureVideo = video as CapturableVideo;
  const capture = captureVideo.captureStream ?? captureVideo.mozCaptureStream;
  if (!capture) throw new Error('This browser cannot stream a local video element. Keep watching with a matching local file.');

  const stream = capture.call(video);
  const tracks = stream.getTracks().filter((track) =>
    (track.kind === 'video' || track.kind === 'audio') && track.readyState === 'live',
  );
  if (!tracks.some((track) => track.kind === 'video')) {
    for (const track of tracks) track.stop();
    throw new Error('The selected video cannot provide a live video stream in this browser.');
  }
  return tracks;
}

function readRemoteVideoTrack(room: Room): RemoteVideoTrack | null {
  for (const participant of room.remoteParticipants.values()) {
    const publication = participant.getTrackPublication(Track.Source.ScreenShare);
    const track = publication?.videoTrack;
    if (publication?.isSubscribed && track?.source === Track.Source.ScreenShare) return track as RemoteVideoTrack;
  }
  return null;
}

function readRemoteVideoPublication(room: Room): RemoteTrackPublication | null {
  for (const participant of room.remoteParticipants.values()) {
    const publication = participant.getTrackPublication(Track.Source.ScreenShare);
    if (publication?.isSubscribed && publication.kind === Track.Kind.Video) return publication;
  }
  return null;
}

function maxHeightFromTrackName(name: string | undefined): number | null {
  const match = /^watch-playback-(360|720|1080)p$/.exec(name ?? '');
  return match ? Number(match[1]) : null;
}

function readRemoteAudioTrack(room: Room): RemoteAudioTrack | null {
  for (const participant of room.remoteParticipants.values()) {
    const publication = participant.getTrackPublication(Track.Source.ScreenShareAudio);
    const track = publication?.audioTrack;
    if (publication?.isSubscribed && track?.source === Track.Source.ScreenShareAudio) return track as RemoteAudioTrack;
  }
  return null;
}

export function useRoomPlaybackStream({
  roomId,
  sourceFingerprint,
  streamSessionId,
  isOwner,
  localSourceLoaded,
  streamProfile,
  videoRef,
  setUsingHostPlayback,
}: RoomPlaybackStreamOptions) {
  const activeRef = useRef<ActivePlaybackStream | null>(null);
  const operationRef = useRef(0);
  const connectingRef = useRef(false);
  const autoConnectedSessionRef = useRef<string | null>(null);
  const autoStartedPublisherKeyRef = useRef<string | null>(null);
  const mountedRef = useRef(false);
  const latestRef = useRef({ roomId, sourceFingerprint, streamSessionId, isOwner, localSourceLoaded });
  latestRef.current = { roomId, sourceFingerprint, streamSessionId, isOwner, localSourceLoaded };

  const [phase, setPhase] = useState<RoomPlaybackStreamPhase>('off');
  const [remoteVideoTrack, setRemoteVideoTrack] = useState<RemoteVideoTrack | null>(null);
  const [remoteAudioTrack, setRemoteAudioTrack] = useState<RemoteAudioTrack | null>(null);
  const [remoteMaxHeight, setRemoteMaxHeight] = useState<number | null>(null);
  const [remoteQuality, setRemoteQualityState] = useState<'auto' | 180 | 360 | 540 | 720 | 1080>('auto');
  const [error, setError] = useState('');
  const [usingHostPlayback, setUsingHostPlaybackState] = useState(false);
  useAutoDismiss(error, () => setError(''), 10_000);
  const canCapture = typeof HTMLVideoElement !== 'undefined' &&
    ('captureStream' in HTMLVideoElement.prototype || 'mozCaptureStream' in HTMLVideoElement.prototype);
  const canPublish = Boolean(isOwner && sourceFingerprint && localSourceLoaded);

  const setHostPlaybackSelection = useCallback((enabled: boolean) => {
    setUsingHostPlaybackState(enabled);
    setUsingHostPlayback(enabled);
  }, [setUsingHostPlayback]);

  const disposeActive = useCallback(async (
    active: ActivePlaybackStream,
    requestStop: boolean,
    visibleError = '',
  ) => {
    if (activeRef.current !== active) return;
    activeRef.current = null;
    active.stopRequested = true;
    for (const [track, listener] of active.endedListeners) track.removeEventListener('ended', listener);
    active.endedListeners.clear();

    let cleanupFailed = false;
    for (const track of active.publishedTracks) {
      try {
        await active.room.localParticipant.unpublishTrack(track, false);
      } catch {
        cleanupFailed = true;
      }
    }
    active.publishedTracks = [];
    for (const track of active.capturedTracks) {
      try { track.stop(); } catch { cleanupFailed = true; }
    }
    active.capturedTracks = [];
    active.room.off(RoomEvent.Disconnected, active.onDisconnected);
    active.room.off(RoomEvent.TrackSubscribed, active.onTrackSubscribed);
    active.room.off(RoomEvent.TrackUnsubscribed, active.onTrackUnsubscribed);
    try { await active.room.disconnect(); } catch { cleanupFailed = true; }

    if (requestStop && active.role === 'publisher') {
      rememberHostStreamingIntent(active.roomId, active.sourceFingerprint, false);
      try {
      await stopPlaybackStream(active.roomId, active.sourceFingerprint, active.streamSessionId);
      } catch {
        cleanupFailed = true;
      }
    }

    if (mountedRef.current && activeRef.current === null) {
      setRemoteVideoTrack(null);
      setRemoteAudioTrack(null);
      setRemoteMaxHeight(null);
      setRemoteQualityState('auto');
      setHostPlaybackSelection(false);
      setError(visibleError || (cleanupFailed ? 'The playback stream stopped, but some cleanup could not be confirmed.' : ''));
      setPhase(visibleError || cleanupFailed ? 'error' : 'off');
    }
  }, [setHostPlaybackSelection]);

  const setRemoteQuality = useCallback((height: 'auto' | 180 | 360 | 540 | 720 | 1080) => {
    const active = activeRef.current;
    if (!active || active.role !== 'subscriber') return;
    const publication = readRemoteVideoPublication(active.room);
    if (!publication) return;
    const maxHeight = maxHeightFromTrackName(publication.trackName) ?? 360;
    const boundedHeight = height === 'auto' ? maxHeight : Math.min(height, maxHeight);
    const quality = maxHeight >= 1080
      ? boundedHeight <= 360 ? VideoQuality.LOW : boundedHeight <= 720 ? VideoQuality.MEDIUM : VideoQuality.HIGH
      : maxHeight >= 720
        ? boundedHeight <= 180 ? VideoQuality.LOW : boundedHeight <= 360 ? VideoQuality.MEDIUM : VideoQuality.HIGH
        : boundedHeight <= 180 ? VideoQuality.LOW : VideoQuality.HIGH;
    publication.setVideoQuality(quality);
    setRemoteQualityState(height === 'auto' ? 'auto' : boundedHeight as 180 | 360 | 540 | 720 | 1080);
  }, []);

  const isCurrentOperation = useCallback((
    operation: number,
    roomIdForOperation: string,
    fingerprint: string,
    role: PlaybackStreamRole,
    sessionIdAtStart: string | null,
    issuedStreamSessionId?: string,
  ) => {
    const latest = latestRef.current;
    const sessionMatches = role === 'subscriber'
      ? latest.streamSessionId === sessionIdAtStart
      : latest.streamSessionId === sessionIdAtStart || latest.streamSessionId === issuedStreamSessionId;
    return mountedRef.current && operationRef.current === operation &&
      latest.roomId === roomIdForOperation && latest.sourceFingerprint === fingerprint && sessionMatches &&
      (role === 'publisher' ? latest.isOwner && latest.localSourceLoaded : !latest.isOwner);
  }, []);

  const isCurrentPendingPublisherGeneration = useCallback((
    roomIdForOperation: string,
    fingerprint: string,
    sessionIdAtStart: string | null,
    issuedSessionId: string,
  ) => {
    const latest = latestRef.current;
    return latest.roomId === roomIdForOperation && latest.sourceFingerprint === fingerprint &&
      latest.isOwner && latest.localSourceLoaded &&
      (latest.streamSessionId === sessionIdAtStart || latest.streamSessionId === issuedSessionId);
  }, []);

  const isCurrentActiveGeneration = useCallback((active: ActivePlaybackStream) => {
    const latest = latestRef.current;
    const sessionMatches = active.role === 'publisher'
      ? active.streamSessionObserved
        ? latest.streamSessionId === active.streamSessionId
        : latest.streamSessionId === active.previousStreamSessionId || latest.streamSessionId === active.streamSessionId
      : latest.streamSessionId === active.streamSessionId;
    return latest.roomId === active.roomId && latest.sourceFingerprint === active.sourceFingerprint && sessionMatches &&
      (active.role === 'publisher' ? latest.isOwner && latest.localSourceLoaded : !latest.isOwner);
  }, []);

  const connect = useCallback(async (role: PlaybackStreamRole) => {
    if (!sourceFingerprint || (role === 'subscriber' && !streamSessionId) || activeRef.current || connectingRef.current || phase === 'connecting' || phase === 'publishing') return;
    if (role === 'publisher' && (!canPublish || !canCapture)) {
      setError(canCapture ? 'Load the matching local video before starting a host stream.' : 'This browser cannot capture local video. Use synchronized matching files instead.');
      setPhase('error');
      return;
    }

    const operation = ++operationRef.current;
    connectingRef.current = true;
    const roomIdForOperation = roomId;
    const fingerprintForOperation = sourceFingerprint;
    const sessionIdAtStart = streamSessionId;
    setError('');
    setRemoteVideoTrack(null);
    setPhase('connecting');

    let capturedTracks: MediaStreamTrack[] = [];
    let active: ActivePlaybackStream | null = null;
    let sessionIssued = false;
    let issuedStreamSessionId: string | null = null;
    if (role === 'publisher') cancelPendingPublisherStop(roomIdForOperation, fingerprintForOperation);
    try {
      const session = await requestPlaybackStreamSession(roomIdForOperation, role, fingerprintForOperation, sessionIdAtStart);
      sessionIssued = true;
      issuedStreamSessionId = session.streamSessionId;
      if (!isCurrentOperation(operation, roomIdForOperation, fingerprintForOperation, role, sessionIdAtStart, session.streamSessionId)) {
        if (role === 'publisher' && sessionIssued && issuedStreamSessionId &&
          isCurrentPendingPublisherGeneration(roomIdForOperation, fingerprintForOperation, sessionIdAtStart, issuedStreamSessionId)) {
          await stopPlaybackStream(roomIdForOperation, fingerprintForOperation, issuedStreamSessionId).catch(() => {});
        }
        return;
      }

      if (role === 'publisher') {
        const video = videoRef.current;
        if (!video || !latestRef.current.localSourceLoaded) throw new Error('Load the matching local video before starting a host stream.');
        capturedTracks = readCapturedMediaTracks(video);
      }

      const liveKitRoom = new Room();
      const playbackStream: ActivePlaybackStream = {
        room: liveKitRoom,
        roomId: roomIdForOperation,
        role,
        sourceFingerprint: fingerprintForOperation,
        streamSessionId: session.streamSessionId,
        previousStreamSessionId: sessionIdAtStart,
        streamSessionObserved: role === 'subscriber' || latestRef.current.streamSessionId === session.streamSessionId,
        capturedTracks,
        publishedTracks: [],
        endedListeners: new Map(),
        stopRequested: false,
        onDisconnected: () => {},
        onTrackSubscribed: () => {},
        onTrackUnsubscribed: () => {},
      };
      playbackStream.onDisconnected = () => {
        if (activeRef.current !== playbackStream || playbackStream.stopRequested) return;
        void disposeActive(playbackStream, false, 'The host playback connection ended. Reconnect to continue.');
      };
      playbackStream.onTrackSubscribed = (track: RemoteTrack) => {
        if (!mountedRef.current || activeRef.current !== playbackStream) return;
        if (track.kind === Track.Kind.Video && track.source === Track.Source.ScreenShare) {
          setRemoteVideoTrack(track as RemoteVideoTrack);
          const publication = readRemoteVideoPublication(playbackStream.room);
          setRemoteMaxHeight(maxHeightFromTrackName(publication?.trackName) ?? 360);
          setRemoteQualityState('auto');
          if (!latestRef.current.isOwner && !latestRef.current.localSourceLoaded) setHostPlaybackSelection(true);
        }
        if (track.kind === Track.Kind.Audio && track.source === Track.Source.ScreenShareAudio) setRemoteAudioTrack(track as RemoteAudioTrack);
      };
      playbackStream.onTrackUnsubscribed = (track: RemoteTrack) => {
        if (!mountedRef.current || activeRef.current !== playbackStream) return;
        if (track.kind === Track.Kind.Video && track.source === Track.Source.ScreenShare) {
          setRemoteVideoTrack((current) => current === track ? null : current);
          setRemoteMaxHeight(null);
          setRemoteQualityState('auto');
          setHostPlaybackSelection(false);
        }
        if (track.kind === Track.Kind.Audio && track.source === Track.Source.ScreenShareAudio) {
          setRemoteAudioTrack((current) => current === track ? null : current);
        }
      };
      active = playbackStream;
      activeRef.current = playbackStream;
      liveKitRoom.on(RoomEvent.Disconnected, playbackStream.onDisconnected);
      liveKitRoom.on(RoomEvent.TrackSubscribed, playbackStream.onTrackSubscribed);
      liveKitRoom.on(RoomEvent.TrackUnsubscribed, playbackStream.onTrackUnsubscribed);

      if (role === 'publisher') {
        for (const track of capturedTracks) {
          const onEnded = () => {
            if (activeRef.current === playbackStream) {
              void disposeActive(playbackStream, isCurrentActiveGeneration(playbackStream), 'The local video stream ended. Start it again to continue sharing.');
            }
          };
          playbackStream.endedListeners.set(track, onEnded);
          track.addEventListener('ended', onEnded, { once: true });
        }
      }

      await liveKitRoom.connect(session.serverUrl, session.token);
      if (!isCurrentOperation(operation, roomIdForOperation, fingerprintForOperation, role, sessionIdAtStart, session.streamSessionId) || activeRef.current !== playbackStream) {
        await disposeActive(playbackStream, false);
        return;
      }

      if (role === 'publisher') {
        setPhase('publishing');
        const capturedHeight = capturedTracks.find((track) => track.kind === 'video')?.getSettings().height;
        const streamMaxHeight = capturedHeight && capturedHeight < streamProfile.maxHeight
          ? capturedHeight >= 720 ? 720 : capturedHeight >= 360 ? 360 : streamProfile.maxHeight
          : streamProfile.maxHeight;
        for (const track of capturedTracks) {
          if (!isCurrentOperation(operation, roomIdForOperation, fingerprintForOperation, role, sessionIdAtStart, session.streamSessionId) || activeRef.current !== playbackStream) {
            await disposeActive(playbackStream, false);
            return;
          }
          const source = track.kind === 'video' ? Track.Source.ScreenShare : Track.Source.ScreenShareAudio;
          const publishOptions = source === Track.Source.ScreenShare
            ? {
                source,
                name: `watch-playback-${streamMaxHeight}p`,
                simulcast: true,
                screenShareEncoding: streamProfile.screenShareEncoding,
                screenShareSimulcastLayers: streamMaxHeight >= 1080
                  ? [VideoPresets.h360, VideoPresets.h720]
                  : streamMaxHeight >= 720
                    ? [VideoPresets.h180, VideoPresets.h360]
                    : [VideoPresets.h180],
              }
            : { source };
          await liveKitRoom.localParticipant.publishTrack(track, publishOptions);
          if (operationRef.current !== operation || activeRef.current !== playbackStream) {
            try { await liveKitRoom.localParticipant.unpublishTrack(track, false); } catch { /* The stream is already being torn down. */ }
            return;
          }
          playbackStream.publishedTracks.push(track);
          if (track.readyState !== 'live') throw new Error('The captured media ended while starting the host stream.');
        }
        setPhase('streaming');
        rememberHostStreamingIntent(roomIdForOperation, fingerprintForOperation, true);
      } else {
        const currentTrack = readRemoteVideoTrack(liveKitRoom);
        if (currentTrack) {
          setRemoteVideoTrack(currentTrack);
          const publication = readRemoteVideoPublication(liveKitRoom);
          setRemoteMaxHeight(maxHeightFromTrackName(publication?.trackName) ?? 360);
          setRemoteQualityState('auto');
          if (!latestRef.current.isOwner && !latestRef.current.localSourceLoaded) setHostPlaybackSelection(true);
        }
        const currentAudioTrack = readRemoteAudioTrack(liveKitRoom);
        if (currentAudioTrack) setRemoteAudioTrack(currentAudioTrack);
        setPhase('connected');
      }
    } catch (cause) {
      if (active) await disposeActive(active, role === 'publisher' && isCurrentActiveGeneration(active));
      else {
        for (const track of capturedTracks) { try { track.stop(); } catch { /* Keep cleaning remaining tracks. */ } }
        if (role === 'publisher' && sessionIssued && issuedStreamSessionId &&
          isCurrentPendingPublisherGeneration(roomIdForOperation, fingerprintForOperation, sessionIdAtStart, issuedStreamSessionId)) {
          await stopPlaybackStream(roomIdForOperation, fingerprintForOperation, issuedStreamSessionId).catch(() => {});
        }
      }
      if (mountedRef.current && operationRef.current === operation) {
        setHostPlaybackSelection(false);
        setError(cause instanceof Error ? cause.message : 'The playback stream could not connect.');
        setPhase('error');
      }
    } finally {
      if (operationRef.current === operation) connectingRef.current = false;
    }
  }, [canCapture, canPublish, disposeActive, isCurrentActiveGeneration, isCurrentOperation, isCurrentPendingPublisherGeneration, phase, roomId, setHostPlaybackSelection, sourceFingerprint, streamProfile, streamSessionId, videoRef]);

  const startHostStream = useCallback(() => {
    if (sourceFingerprint) autoStartedPublisherKeyRef.current = streamIntentKey(roomId, sourceFingerprint);
    return connect('publisher');
  }, [connect, roomId, sourceFingerprint]);
  const connectAsSubscriber = useCallback(() => connect('subscriber'), [connect]);

  const stop = useCallback(async () => {
    operationRef.current += 1;
    connectingRef.current = false;
    const active = activeRef.current;
    if (active) {
      if (active.role === 'publisher') {
        rememberHostStreamingIntent(active.roomId, active.sourceFingerprint, false);
        cancelPendingPublisherStop(active.roomId, active.sourceFingerprint);
      }
      await disposeActive(active, active.role === 'publisher' && isCurrentActiveGeneration(active));
    } else if (mountedRef.current) {
      setRemoteVideoTrack(null);
      setRemoteAudioTrack(null);
      setRemoteMaxHeight(null);
      setRemoteQualityState('auto');
      setHostPlaybackSelection(false);
      setError('');
      setPhase('off');
    }
  }, [disposeActive, isCurrentActiveGeneration, setHostPlaybackSelection]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      operationRef.current += 1;
      const active = activeRef.current;
      if (!active) return;
      const resumeAfterRemount = active.role === 'publisher' && isCurrentActiveGeneration(active);
      if (resumeAfterRemount) {
        schedulePublisherStop(active.roomId, active.sourceFingerprint, active.streamSessionId);
      }
      void disposeActive(active, false);
    };
  }, [disposeActive, isCurrentActiveGeneration]);

  useEffect(() => {
    const active = activeRef.current;
    if (!active) return;
    if (active.streamSessionId === streamSessionId) active.streamSessionObserved = true;
    const sourceChanged = active.roomId !== roomId || active.sourceFingerprint !== sourceFingerprint || active.streamSessionId !== streamSessionId;
    const roleChanged = active.role === 'publisher' ? !isOwner || !localSourceLoaded : isOwner;
    if (sourceChanged || roleChanged || !sourceFingerprint) {
      const stopLocalPublisher = active.role === 'publisher' && isOwner && !localSourceLoaded &&
        roomId === active.roomId && sourceFingerprint === active.sourceFingerprint;
      if (active.role === 'publisher' && (sourceChanged || roleChanged)) {
        rememberHostStreamingIntent(active.roomId, active.sourceFingerprint, false);
      }
      operationRef.current += 1;
      void disposeActive(active, stopLocalPublisher);
    }
  }, [disposeActive, isOwner, localSourceLoaded, roomId, sourceFingerprint, streamSessionId]);

  useEffect(() => {
    if (isOwner || !streamSessionId || !sourceFingerprint) {
      if (!streamSessionId) autoConnectedSessionRef.current = null;
      return;
    }
    if (autoConnectedSessionRef.current === streamSessionId) return;
    if (activeRef.current || connectingRef.current) return;
    if (phase === 'connecting' || phase === 'publishing') return;
    autoConnectedSessionRef.current = streamSessionId;
    void connect('subscriber');
  }, [connect, isOwner, phase, sourceFingerprint, streamSessionId]);

  useEffect(() => {
    if (!isOwner || !sourceFingerprint || !localSourceLoaded || !canPublish || !canCapture) return;
    const key = streamIntentKey(roomId, sourceFingerprint);
    if (autoStartedPublisherKeyRef.current === key) return;
    if (!readHostStreamingIntent(roomId, sourceFingerprint)) return;
    if (activeRef.current || connectingRef.current) return;
    if (phase === 'connecting' || phase === 'publishing' || phase === 'streaming') return;
    autoStartedPublisherKeyRef.current = key;
    void connect('publisher');
  }, [canCapture, canPublish, connect, isOwner, localSourceLoaded, phase, roomId, sourceFingerprint]);

  return {
    phase,
    remoteVideoTrack,
    remoteAudioTrack,
    remoteMaxHeight,
    remoteQuality,
    setRemoteQuality,
    error,
    canCapture,
    canPublish,
    outgoingProfile: {
      maxBitrate: streamProfile.maxBitrate,
      maxFrameRate: streamProfile.maxFrameRate,
    },
    usingHostPlayback,
    startHostStream,
    connectAsSubscriber,
    setUsingHostPlayback: setHostPlaybackSelection,
    stop,
  };
}
