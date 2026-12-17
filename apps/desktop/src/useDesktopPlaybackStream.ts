import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  Room,
  RoomEvent,
  Track,
  type RemoteAudioTrack,
  type RemoteTrack,
  type RemoteVideoTrack,
} from 'livekit-client';
import { requestDesktopPlaybackStreamSession, stopDesktopPlaybackStream } from './desktop-playback-stream-client';

export type DesktopPlaybackStreamPhase = 'off' | 'connecting' | 'publishing' | 'streaming' | 'connected' | 'reconnecting' | 'error';

type StreamRole = 'publisher' | 'subscriber';
type StreamState = {
  roomId: string;
  sourceFingerprint: string;
  role: StreamRole;
  streamSessionId: string;
  previousStreamSessionId: string | null;
  observedSession: boolean;
  room: Room;
  capturedTracks: MediaStreamTrack[];
  publishedTracks: MediaStreamTrack[];
  ended: Map<MediaStreamTrack, () => void>;
  stopping: boolean;
};
type PendingConnection = {
  operation: number;
  roomId: string;
  sourceFingerprint: string;
  role: StreamRole;
  previousStreamSessionId: string | null;
};

type StreamOptions = {
  roomId: string;
  sourceFingerprint: string | null;
  streamSessionId: string | null;
  isOwner: boolean;
  localSourceLoaded: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
};

type CapturableVideo = HTMLVideoElement & {
  captureStream?: () => MediaStream;
  mozCaptureStream?: () => MediaStream;
};

function captureLocalVideo(video: HTMLVideoElement): MediaStreamTrack[] {
  const capturable = video as CapturableVideo;
  const capture = capturable.captureStream ?? capturable.mozCaptureStream;
  if (!capture) throw new Error('This app cannot stream a local video on this device. Continue with a matching local file.');
  const tracks = capture.call(video).getTracks().filter((track) => track.readyState === 'live');
  if (!tracks.some((track) => track.kind === 'video')) {
    for (const track of tracks) track.stop();
    throw new Error('The selected local video did not provide a streamable video track.');
  }
  return tracks;
}

function findRemoteTracks(room: Room): { video: RemoteVideoTrack | null; audio: RemoteAudioTrack | null } {
  let video: RemoteVideoTrack | null = null;
  let audio: RemoteAudioTrack | null = null;
  for (const participant of room.remoteParticipants.values()) {
    const videoPublication = participant.getTrackPublication(Track.Source.ScreenShare);
    if (videoPublication?.isSubscribed && videoPublication.videoTrack?.source === Track.Source.ScreenShare) {
      video = videoPublication.videoTrack as RemoteVideoTrack;
    }
    const audioPublication = participant.getTrackPublication(Track.Source.ScreenShareAudio);
    if (audioPublication?.isSubscribed && audioPublication.audioTrack?.source === Track.Source.ScreenShareAudio) {
      audio = audioPublication.audioTrack as RemoteAudioTrack;
    }
  }
  return { video, audio };
}

export function useDesktopPlaybackStream({
  roomId,
  sourceFingerprint,
  streamSessionId,
  isOwner,
  localSourceLoaded,
  videoRef,
}: StreamOptions) {
  const activeRef = useRef<StreamState | null>(null);
  const pendingRef = useRef<PendingConnection | null>(null);
  const operationRef = useRef(0);
  const connectingOperationRef = useRef<number | null>(null);
  const mountedRef = useRef(false);
  const latestRef = useRef({ roomId, sourceFingerprint, streamSessionId, isOwner, localSourceLoaded });
  latestRef.current = { roomId, sourceFingerprint, streamSessionId, isOwner, localSourceLoaded };

  const [phase, setPhase] = useState<DesktopPlaybackStreamPhase>('off');
  const [videoTrack, setVideoTrack] = useState<RemoteVideoTrack | null>(null);
  const [audioTrack, setAudioTrack] = useState<RemoteAudioTrack | null>(null);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [error, setError] = useState('');
  const canCapture = typeof HTMLVideoElement !== 'undefined' &&
    ('captureStream' in HTMLVideoElement.prototype || 'mozCaptureStream' in HTMLVideoElement.prototype);
  const canPublish = Boolean(isOwner && sourceFingerprint && localSourceLoaded);

  const isCurrentGeneration = useCallback((active: StreamState) => {
    const latest = latestRef.current;
    const sessionMatches = active.role === 'subscriber'
      ? latest.streamSessionId === active.streamSessionId
      : latest.streamSessionId === active.streamSessionId ||
        (!active.observedSession && latest.streamSessionId === active.previousStreamSessionId);
    return latest.roomId === active.roomId && latest.sourceFingerprint === active.sourceFingerprint && sessionMatches &&
      (active.role === 'publisher' ? latest.isOwner && latest.localSourceLoaded : !latest.isOwner);
  }, []);

  const dispose = useCallback(async (active: StreamState, requestStop: boolean) => {
    if (activeRef.current !== active) return;
    const shouldStop = requestStop && active.role === 'publisher' && isCurrentGeneration(active);
    activeRef.current = null;
    active.stopping = true;
    for (const [track, listener] of active.ended) track.removeEventListener('ended', listener);
    active.ended.clear();
    for (const track of active.publishedTracks) {
      try { await active.room.localParticipant.unpublishTrack(track, false); } catch { /* Continue releasing other tracks. */ }
    }
    active.publishedTracks = [];
    for (const track of active.capturedTracks) {
      try { track.stop(); } catch { /* Continue releasing other tracks. */ }
    }
    active.capturedTracks = [];
    try { await active.room.disconnect(); } catch { /* Room teardown is best effort after local track release. */ }
    if (shouldStop) {
      try {
        await stopDesktopPlaybackStream({
          roomId: active.roomId,
          sourceFingerprint: active.sourceFingerprint,
          streamSessionId: active.streamSessionId,
        });
      } catch {
        if (mountedRef.current) setError('The stream ended locally, but the server could not confirm its stop.');
      }
    }
    if (mountedRef.current) {
      setVideoTrack(null);
      setAudioTrack(null);
      setAudioBlocked(false);
      setPhase('off');
    }
  }, [isCurrentGeneration]);

  const connect = useCallback(async (role: StreamRole) => {
    if (!sourceFingerprint || activeRef.current || connectingOperationRef.current !== null ||
      (role === 'subscriber' && !streamSessionId) || phase === 'connecting' || phase === 'publishing') return;
    if (role === 'publisher' && (!canPublish || !canCapture)) {
      setError(canCapture ? 'Load the matching local video before starting a host stream.' : 'This app cannot capture local video. Use matching local files instead.');
      setPhase('error');
      return;
    }

    const operation = ++operationRef.current;
    const roomIdAtStart = roomId;
    const fingerprintAtStart = sourceFingerprint;
    const previousSessionId = streamSessionId;
    connectingOperationRef.current = operation;
    pendingRef.current = {
      operation,
      roomId: roomIdAtStart,
      sourceFingerprint: fingerprintAtStart,
      role,
      previousStreamSessionId: previousSessionId,
    };
    setError('');
    setVideoTrack(null);
    setAudioTrack(null);
    setPhase('connecting');
    let capturedTracks: MediaStreamTrack[] = [];
    let active: StreamState | null = null;
    let issuedSessionId: string | null = null;
    try {
      const session = await requestDesktopPlaybackStreamSession({
        roomId: roomIdAtStart,
        role,
        sourceFingerprint: fingerprintAtStart,
        ...(role === 'subscriber' && previousSessionId ? { streamSessionId: previousSessionId } : {}),
      });
      issuedSessionId = session.streamSessionId;
      const latest = latestRef.current;
      const generationStillCurrent = mountedRef.current && operationRef.current === operation &&
        latest.roomId === roomIdAtStart && latest.sourceFingerprint === fingerprintAtStart &&
        (role === 'subscriber'
          ? latest.streamSessionId === previousSessionId && !latest.isOwner
          : latest.isOwner && latest.localSourceLoaded &&
            (latest.streamSessionId === previousSessionId || latest.streamSessionId === session.streamSessionId));
      if (!generationStillCurrent) {
        if (role === 'publisher' && latest.roomId === roomIdAtStart && latest.sourceFingerprint === fingerprintAtStart &&
          latest.isOwner && latest.localSourceLoaded) {
          // Stops are generation-bound on the API, so a delayed cleanup for this
          // token cannot revoke a newer publisher session.
          await stopDesktopPlaybackStream({ roomId: roomIdAtStart, sourceFingerprint: fingerprintAtStart, streamSessionId: session.streamSessionId }).catch(() => {});
        }
        return;
      }
      if (role === 'publisher') {
        const video = videoRef.current;
        if (!video || !latestRef.current.localSourceLoaded) throw new Error('Load the matching local video before starting a host stream.');
        capturedTracks = captureLocalVideo(video);
      }

      const liveKitRoom = new Room({ adaptiveStream: true, dynacast: true });
      const stream: StreamState = {
        roomId: roomIdAtStart,
        sourceFingerprint: fingerprintAtStart,
        role,
        streamSessionId: session.streamSessionId,
        previousStreamSessionId: previousSessionId,
        observedSession: role === 'subscriber' || latestRef.current.streamSessionId === session.streamSessionId,
        room: liveKitRoom,
        capturedTracks,
        publishedTracks: [],
        ended: new Map(),
        stopping: false,
      };
      active = stream;
      activeRef.current = stream;
      liveKitRoom.on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
        if (activeRef.current !== stream) return;
        if (track.kind === Track.Kind.Video && track.source === Track.Source.ScreenShare) setVideoTrack(track as RemoteVideoTrack);
        if (track.kind === Track.Kind.Audio && track.source === Track.Source.ScreenShareAudio) setAudioTrack(track as RemoteAudioTrack);
      });
      liveKitRoom.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
        if (activeRef.current !== stream) return;
        if (track.kind === Track.Kind.Video && track.source === Track.Source.ScreenShare) setVideoTrack((current) => current === track ? null : current);
        if (track.kind === Track.Kind.Audio && track.source === Track.Source.ScreenShareAudio) setAudioTrack((current) => current === track ? null : current);
      });
      liveKitRoom.on(RoomEvent.Reconnecting, () => {
        if (activeRef.current === stream) setPhase('reconnecting');
      });
      liveKitRoom.on(RoomEvent.Reconnected, () => {
        if (activeRef.current === stream) setPhase(role === 'publisher' ? 'streaming' : 'connected');
      });
      liveKitRoom.on(RoomEvent.AudioPlaybackStatusChanged, () => {
        if (activeRef.current === stream) setAudioBlocked(!liveKitRoom.canPlaybackAudio);
      });
      liveKitRoom.on(RoomEvent.Disconnected, () => {
        if (activeRef.current === stream && !stream.stopping) void dispose(stream, role === 'publisher');
      });
      if (role === 'publisher') {
        for (const track of capturedTracks) {
          const onEnded = () => {
            if (activeRef.current === stream) void dispose(stream, true);
          };
          stream.ended.set(track, onEnded);
          track.addEventListener('ended', onEnded, { once: true });
        }
      }

      await liveKitRoom.connect(session.serverUrl, session.token);
      if (operationRef.current !== operation || activeRef.current !== stream) {
        await dispose(stream, false);
        return;
      }
      if (role === 'publisher') {
        setPhase('publishing');
        for (const track of capturedTracks) {
          const source = track.kind === 'video' ? Track.Source.ScreenShare : Track.Source.ScreenShareAudio;
          const options = source === Track.Source.ScreenShare
            ? { source, screenShareEncoding: { maxBitrate: 600_000, maxFramerate: 15 } }
            : { source };
          await liveKitRoom.localParticipant.publishTrack(track, options);
          if (operationRef.current !== operation || activeRef.current !== stream) {
            try { await liveKitRoom.localParticipant.unpublishTrack(track, false); } catch { /* The room is already closing. */ }
            return;
          }
          stream.publishedTracks.push(track);
          if (track.readyState !== 'live') throw new Error('The local video ended while the host stream was starting.');
        }
        setPhase('streaming');
      } else {
        const remote = findRemoteTracks(liveKitRoom);
        // Pause the local copy before the parent unmounts its player in favor of
        // the remote host stream, so its audio cannot continue underneath it.
        videoRef.current?.pause();
        setVideoTrack(remote.video);
        setAudioTrack(remote.audio);
        setAudioBlocked(!liveKitRoom.canPlaybackAudio);
        setPhase('connected');
      }
    } catch (cause) {
      if (active) await dispose(active, role === 'publisher' && isCurrentGeneration(active));
      else {
        for (const track of capturedTracks) { try { track.stop(); } catch { /* Continue track cleanup. */ } }
        const latest = latestRef.current;
        if (role === 'publisher' && issuedSessionId && latest.roomId === roomIdAtStart &&
          latest.sourceFingerprint === fingerprintAtStart && latest.isOwner && latest.localSourceLoaded) {
          await stopDesktopPlaybackStream({ roomId: roomIdAtStart, sourceFingerprint: fingerprintAtStart, streamSessionId: issuedSessionId }).catch(() => {});
        }
      }
      if (mountedRef.current && operationRef.current === operation) {
        setError(cause instanceof Error ? cause.message : 'The playback stream could not connect.');
        setPhase('error');
      }
    } finally {
      if (pendingRef.current?.operation === operation) pendingRef.current = null;
      if (connectingOperationRef.current === operation) connectingOperationRef.current = null;
    }
  }, [canCapture, canPublish, dispose, isCurrentGeneration, phase, roomId, sourceFingerprint, streamSessionId, videoRef]);

  const startHostStream = useCallback(() => connect('publisher'), [connect]);
  const joinHostStream = useCallback(() => connect('subscriber'), [connect]);

  const stop = useCallback(async () => {
    operationRef.current += 1;
    connectingOperationRef.current = null;
    pendingRef.current = null;
    const active = activeRef.current;
    if (active) await dispose(active, active.role === 'publisher' && isCurrentGeneration(active));
    else {
      setVideoTrack(null);
      setAudioTrack(null);
      setAudioBlocked(false);
      setError('');
      setPhase('off');
    }
  }, [dispose, isCurrentGeneration]);

  const enableAudio = useCallback(async () => {
    const active = activeRef.current;
    if (!active) return;
    try {
      await active.room.startAudio();
      if (activeRef.current === active) {
        setAudioBlocked(!active.room.canPlaybackAudio);
        if (active.room.canPlaybackAudio) setError('');
      }
    } catch {
      if (activeRef.current === active) setError('Host audio could not start. Choose Enable host audio again.');
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      operationRef.current += 1;
      const active = activeRef.current;
      if (active) void dispose(active, active.role === 'publisher' && isCurrentGeneration(active));
    };
  }, [dispose, isCurrentGeneration]);

  useEffect(() => {
    const pending = pendingRef.current;
    if (pending) {
      const latest = latestRef.current;
      const pendingStillCurrent = latest.roomId === pending.roomId &&
        latest.sourceFingerprint === pending.sourceFingerprint &&
        (pending.role === 'publisher'
          ? latest.isOwner && latest.localSourceLoaded
          : !latest.isOwner && latest.streamSessionId === pending.previousStreamSessionId);
      if (!pendingStillCurrent) {
        operationRef.current += 1;
        connectingOperationRef.current = null;
        pendingRef.current = null;
        setError('');
        setPhase('off');
      }
    }
    const active = activeRef.current;
    if (!active) return;
    if (active.streamSessionId === streamSessionId) active.observedSession = true;
    const sourceChanged = active.roomId !== roomId || active.sourceFingerprint !== sourceFingerprint;
    const sessionChanged = active.role === 'subscriber'
      ? active.streamSessionId !== streamSessionId
      : streamSessionId !== active.streamSessionId && streamSessionId !== active.previousStreamSessionId;
    const roleChanged = active.role === 'publisher' ? !isOwner || !localSourceLoaded : isOwner;
    if (sourceChanged || sessionChanged || roleChanged || !sourceFingerprint) {
      operationRef.current += 1;
      connectingOperationRef.current = null;
      pendingRef.current = null;
      void dispose(active, false);
    }
  }, [dispose, isOwner, localSourceLoaded, roomId, sourceFingerprint, streamSessionId]);

  return {
    phase,
    videoTrack,
    audioTrack,
    audioBlocked,
    error,
    canCapture,
    canPublish,
    startHostStream,
    joinHostStream,
    enableAudio,
    stop,
  };
}
