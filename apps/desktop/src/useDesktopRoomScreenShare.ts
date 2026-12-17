import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { Room } from 'livekit-client';
import type { ScreenShareQualityProfile } from '../../../packages/contracts/screen-share-quality';
import { captureDesktopRoomScreen, stopDesktopRoomCapture } from './desktop-room-media-capture';
import {
  publishDesktopRoomMediaTrack,
  unpublishDesktopRoomMediaTrack,
} from './desktop-room-media-livekit';

type ScreenSession = {
  room: Room;
  tracks: MediaStreamTrack[];
  profile: ScreenShareQualityProfile;
  publications: MediaStreamTrack[];
  ended: Map<MediaStreamTrack, () => void>;
  disposed: boolean;
};

function isCurrentSession(
  session: ScreenSession,
  pendingRef: MutableRefObject<ScreenSession | null>,
  activeRef: MutableRefObject<ScreenSession | null>,
): boolean {
  return pendingRef.current === session || activeRef.current === session;
}

export function useDesktopRoomScreenShare(room: Room | null, enabled: boolean) {
  const [includeAudio, setIncludeAudio] = useState(false);
  const [previewTrack, setPreviewTrack] = useState<MediaStreamTrack | null>(null);
  const [videoTrack, setVideoTrack] = useState<MediaStreamTrack | null>(null);
  const [captureProfile, setCaptureProfile] = useState<ScreenShareQualityProfile | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');
  const mountedRef = useRef(true);
  const roomRef = useRef(room);
  const enabledRef = useRef(enabled);
  const pendingRef = useRef<ScreenSession | null>(null);
  const activeRef = useRef<ScreenSession | null>(null);
  const operationRef = useRef(0);
  const selectingRef = useRef(false);
  const publishingRef = useRef(false);

  roomRef.current = room;
  enabledRef.current = enabled;

  const releaseSession = useCallback(async (session: ScreenSession) => {
    const wasPending = pendingRef.current === session;
    const wasActive = activeRef.current === session;
    if (!wasPending && !wasActive && !session.disposed) return;

    if (!session.disposed) {
      session.disposed = true;
      if (wasPending) pendingRef.current = null;
      if (wasActive) activeRef.current = null;
      for (const [track, listener] of session.ended) track.removeEventListener('ended', listener);
      session.ended.clear();
      stopDesktopRoomCapture(session.tracks);
    }

    if (mountedRef.current) {
      if (wasPending) setPreviewTrack(null);
      if (wasActive) setVideoTrack(null);
      if (wasPending || wasActive) setCaptureProfile(null);
    }

    const publications = session.publications.splice(0);
    await Promise.allSettled(publications.map((track) => unpublishDesktopRoomMediaTrack(session.room, track)));

    if (mountedRef.current) {
      setPublishing(false);
      publishingRef.current = false;
    }
  }, []);

  const cancelPreview = useCallback(() => {
    const session = pendingRef.current;
    if (session) void releaseSession(session);
    setError('');
  }, [releaseSession]);

  const stopSharing = useCallback(() => {
    const session = activeRef.current ?? pendingRef.current;
    if (session) void releaseSession(session);
    setError('');
  }, [releaseSession]);

  const clearError = useCallback(() => setError(''), []);

  const selectScreen = useCallback(async (profile: ScreenShareQualityProfile) => {
    const roomAtStart = roomRef.current;
    if (!roomAtStart || !enabledRef.current || selectingRef.current || publishingRef.current || activeRef.current) return;

    const previousPreview = pendingRef.current;
    if (previousPreview) void releaseSession(previousPreview);
    const operation = ++operationRef.current;
    selectingRef.current = true;
    setSelecting(true);
    setError('');

    let tracks: MediaStreamTrack[] = [];
    try {
      tracks = await captureDesktopRoomScreen(includeAudio, profile);
      if (
        !mountedRef.current || operationRef.current !== operation || roomRef.current !== roomAtStart ||
        !enabledRef.current || roomAtStart.state !== 'connected'
      ) {
        stopDesktopRoomCapture(tracks);
        return;
      }

      const session: ScreenSession = {
        room: roomAtStart,
        tracks,
        profile,
        publications: [],
        ended: new Map(),
        disposed: false,
      };
      pendingRef.current = session;
      for (const track of tracks) {
        const onEnded = () => {
          if (!isCurrentSession(session, pendingRef, activeRef)) return;
          setError('Screen capture ended. Choose Share screen to start again.');
          void releaseSession(session);
        };
        session.ended.set(track, onEnded);
        track.addEventListener('ended', onEnded, { once: true });
      }
      setCaptureProfile(profile);
      setPreviewTrack(tracks.find((track) => track.kind === 'video') ?? null);
    } catch (cause) {
      if (tracks.length > 0) stopDesktopRoomCapture(tracks);
      if (mountedRef.current && operationRef.current === operation) {
        setError(cause instanceof Error ? cause.message : 'Screen sharing could not start.');
      }
    } finally {
      if (operationRef.current === operation) {
        selectingRef.current = false;
        if (mountedRef.current) setSelecting(false);
      }
    }
  }, [includeAudio, releaseSession]);

  const startSharing = useCallback(async () => {
    const session = pendingRef.current;
    if (!session || publishingRef.current || !enabledRef.current || roomRef.current !== session.room) return;

    const operation = ++operationRef.current;
    publishingRef.current = true;
    setPublishing(true);
    setError('');
    try {
      const videoCapture = session.tracks.find((track) => track.kind === 'video' && track.readyState === 'live');
      if (!videoCapture) throw new Error('The screen preview ended. Choose a screen again.');

      await publishDesktopRoomMediaTrack(session.room, videoCapture, 'screen', session.profile);
      if (session.disposed) {
        await unpublishDesktopRoomMediaTrack(session.room, videoCapture);
        return;
      }
      session.publications.push(videoCapture);
      if (
        operationRef.current !== operation || pendingRef.current !== session || !enabledRef.current ||
        roomRef.current !== session.room || session.room.state !== 'connected'
      ) {
        await releaseSession(session);
        return;
      }

      for (const audioCapture of session.tracks.filter((track) => track.kind === 'audio' && track.readyState === 'live')) {
        await publishDesktopRoomMediaTrack(session.room, audioCapture, 'screen-audio');
        if (session.disposed) {
          await unpublishDesktopRoomMediaTrack(session.room, audioCapture);
          return;
        }
        session.publications.push(audioCapture);
        if (
          operationRef.current !== operation || pendingRef.current !== session || !enabledRef.current ||
          roomRef.current !== session.room || session.room.state !== 'connected'
        ) {
          await releaseSession(session);
          return;
        }
      }

      pendingRef.current = null;
      activeRef.current = session;
      setPreviewTrack(null);
      setVideoTrack(videoCapture);
    } catch (cause) {
      await releaseSession(session);
      if (mountedRef.current && operationRef.current === operation) {
        setError(cause instanceof Error ? cause.message : 'Screen sharing could not start.');
      }
    } finally {
      if (operationRef.current === operation) {
        publishingRef.current = false;
        if (mountedRef.current) setPublishing(false);
      }
    }
  }, [releaseSession]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      operationRef.current += 1;
      const pending = pendingRef.current;
      const active = activeRef.current;
      if (pending) void releaseSession(pending);
      if (active && active !== pending) void releaseSession(active);
    };
  }, [releaseSession]);

  useEffect(() => {
    if (!room || !enabled) {
      operationRef.current += 1;
      selectingRef.current = false;
      publishingRef.current = false;
      setSelecting(false);
      setPublishing(false);
      const pending = pendingRef.current;
      const active = activeRef.current;
      if (pending && (!room || pending.room === room)) void releaseSession(pending);
      if (active && active !== pending && (!room || active.room === room)) void releaseSession(active);
      return;
    }

    return () => {
      operationRef.current += 1;
      selectingRef.current = false;
      publishingRef.current = false;
      const pending = pendingRef.current;
      const active = activeRef.current;
      if (pending?.room === room) void releaseSession(pending);
      if (active && active !== pending && active.room === room) void releaseSession(active);
    };
  }, [enabled, releaseSession, room]);

  return {
    includeAudio,
    setIncludeAudio,
    previewTrack,
    videoTrack,
    captureProfile,
    selecting,
    publishing,
    error,
    clearError,
    selectScreen,
    startSharing,
    cancelPreview,
    stopSharing,
  };
}
