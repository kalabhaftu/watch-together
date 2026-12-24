'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  RoomEvent,
  Track,
  type LocalTrack,
  type LocalVideoTrack,
  type Room,
} from 'livekit-client';
import { roomScreenShareErrorMessage, roomScreenShareStopErrorMessage } from './room-screen-share-errors';
import { useAutoDismiss } from '../use-auto-dismiss';
import { useRoomRemoteScreenShareTracks } from './use-room-remote-screen-share-tracks';
import { roomScreenShareCaptureOptions, type RoomScreenShareQualityProfile } from './room-screen-share-quality-policy';
export type { RoomRemoteScreenShareTrack } from './use-room-remote-screen-share-tracks';

export type RoomScreenSharePhase = 'off' | 'requesting' | 'previewing' | 'publishing' | 'sharing';

function stopTracks(tracks: LocalTrack[]) {
  for (const track of tracks) {
    try {
      track.stop();
    } catch {
      // Continue stopping any remaining tracks if the browser has already ended one.
    }
  }
}

export function useRoomScreenShare(room: Room) {
  const [phase, setPhase] = useState<RoomScreenSharePhase>('off');
  const [previewTrack, setPreviewTrack] = useState<LocalVideoTrack | null>(null);
  const [captureProfile, setCaptureProfile] = useState<RoomScreenShareQualityProfile | null>(null);
  const [audioRequested, setAudioRequested] = useState(false);
  const [hasScreenAudio, setHasScreenAudio] = useState(false);
  const remoteScreenTracks = useRoomRemoteScreenShareTracks(room);
  const [error, setError] = useState('');
  const mountedRef = useRef(false);
  const phaseRef = useRef<RoomScreenSharePhase>('off');
  const operationRef = useRef(0);
  const localTrackRef = useRef<LocalVideoTrack | null>(null);
  const captureProfileRef = useRef<RoomScreenShareQualityProfile | null>(null);
  const localTracksRef = useRef<LocalTrack[]>([]);
  const publishedTracksRef = useRef<LocalTrack[]>([]);
  const endedListenersRef = useRef(new Map<LocalTrack, () => void>());
  useAutoDismiss(error, () => setError(''), 8_000);

  const changePhase = useCallback((next: RoomScreenSharePhase) => {
    phaseRef.current = next;
    if (mountedRef.current) setPhase(next);
  }, []);

  const stopCapture = useCallback(async (track: LocalVideoTrack, endMessage?: string) => {
    if (localTrackRef.current !== track) return;

    const localTracks = localTracksRef.current;
    const publishedTracks = publishedTracksRef.current;
    localTrackRef.current = null;
    captureProfileRef.current = null;
    localTracksRef.current = [];
    publishedTracksRef.current = [];
    operationRef.current += 1;

    for (const [localTrack, listener] of endedListenersRef.current) {
      localTrack.mediaStreamTrack.removeEventListener('ended', listener);
    }
    endedListenersRef.current.clear();
    stopTracks(localTracks);

    if (mountedRef.current) {
      setPreviewTrack(null);
      setCaptureProfile(null);
      setAudioRequested(false);
      setHasScreenAudio(false);
      setError('');
    }
    changePhase('off');

    let unpublishFailed = false;
    for (const publishedTrack of publishedTracks) {
      try {
        await room.localParticipant.unpublishTrack(publishedTrack, false);
      } catch {
        unpublishFailed = true;
      }
    }
    if (unpublishFailed && mountedRef.current) setError(roomScreenShareStopErrorMessage());
    else if (endMessage && mountedRef.current) setError(endMessage);
  }, [changePhase, room]);

  const cancelPreview = useCallback(() => {
    setError('');
    const track = localTrackRef.current;
    if (track) void stopCapture(track);
  }, [stopCapture]);

  const startPreview = useCallback(async (
    includeAudio: boolean,
    profile: RoomScreenShareQualityProfile,
  ) => {
    if (!mountedRef.current || phaseRef.current !== 'off') return;

    const operation = ++operationRef.current;
    captureProfileRef.current = profile;
    setCaptureProfile(profile);
    setError('');
    changePhase('requesting');
    let createdTracks: LocalTrack[] = [];

    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        throw Object.assign(new Error('Screen capture is unavailable'), { name: 'MediaUnavailableError' });
      }

      // Keep this call directly on the click path: the browser requires user activation.
      createdTracks = await room.localParticipant.createScreenTracks(
        roomScreenShareCaptureOptions(includeAudio, profile),
      );
      const videoCandidate = createdTracks.find(
        (track) => track.kind === Track.Kind.Video && track.source === Track.Source.ScreenShare,
      );
      if (!videoCandidate) {
        throw Object.assign(new Error('No screen video track was created'), { name: 'TrackInvalidError' });
      }

      const videoTrack = videoCandidate as LocalVideoTrack;
      const audioTrack = createdTracks.find(
        (track) => track.kind === Track.Kind.Audio && track.source === Track.Source.ScreenShareAudio,
      ) ?? null;
      const localTracks = [videoTrack, ...(audioTrack ? [audioTrack] : [])];
      stopTracks(createdTracks.filter((track) => !localTracks.includes(track)));
      if (operationRef.current !== operation || !mountedRef.current) {
        stopTracks(localTracks);
        return;
      }
      if (localTracks.some((track) => track.mediaStreamTrack.readyState !== 'live')) {
        stopTracks(localTracks);
        throw Object.assign(new Error('Screen capture ended before preview'), { name: 'TrackEndedError' });
      }

      localTrackRef.current = videoTrack;
      localTracksRef.current = localTracks;
      publishedTracksRef.current = [];
      for (const localTrack of localTracks) {
        const onEnded = () => void stopCapture(videoTrack, 'Screen capture ended. Sharing has stopped.');
        endedListenersRef.current.set(localTrack, onEnded);
        localTrack.mediaStreamTrack.addEventListener('ended', onEnded, { once: true });
      }
      if (!mountedRef.current || operationRef.current !== operation) {
        void stopCapture(videoTrack);
        return;
      }

      if (localTracks.some((track) => track.mediaStreamTrack.readyState !== 'live')) {
        void stopCapture(videoTrack, 'Screen capture ended before the preview started. Choose a screen to try again.');
        if (mountedRef.current) setError('The screen capture ended before the preview started. Choose a screen to try again.');
        return;
      }
      setAudioRequested(includeAudio);
      setHasScreenAudio(Boolean(audioTrack));
      setPreviewTrack(videoTrack);
      changePhase('previewing');
    } catch (cause) {
      stopTracks(createdTracks);
      if (mountedRef.current && operationRef.current === operation) {
        captureProfileRef.current = null;
        setCaptureProfile(null);
        changePhase('off');
        setError(roomScreenShareErrorMessage(cause));
      }
    }
  }, [changePhase, room, stopCapture]);

  const publishPreview = useCallback(async () => {
    const track = localTrackRef.current;
    if (!track || phaseRef.current !== 'previewing') return;
    const localTracks = localTracksRef.current;
    if (localTracks.some((localTrack) => localTrack.mediaStreamTrack.readyState !== 'live')) {
      await stopCapture(track, 'The screen capture ended. Choose a screen to start a new preview.');
      return;
    }

    const operation = ++operationRef.current;
    const captureProfile = captureProfileRef.current;
    if (!captureProfile) {
      setError('Screen-share quality settings are unavailable. Choose a screen again.');
      return;
    }
    setError('');
    changePhase('publishing');
    try {
      for (const localTrack of localTracks) {
        if (!mountedRef.current || localTrackRef.current !== track || operationRef.current !== operation) {
          if (localTrackRef.current === track) await stopCapture(track);
          return;
        }

        const source = localTrack.source === Track.Source.ScreenShare && localTrack.kind === Track.Kind.Video
          ? Track.Source.ScreenShare
          : localTrack.source === Track.Source.ScreenShareAudio && localTrack.kind === Track.Kind.Audio
            ? Track.Source.ScreenShareAudio
            : null;
        if (!source) throw Object.assign(new Error('Invalid screen capture track'), { name: 'TrackInvalidError' });

        const publishOptions = source === Track.Source.ScreenShare
          ? { source, screenShareEncoding: captureProfile.screenShareEncoding }
          : { source };
        await room.localParticipant.publishTrack(localTrack, publishOptions);
        if (!mountedRef.current || localTrackRef.current !== track || operationRef.current !== operation) {
          try {
            await room.localParticipant.unpublishTrack(localTrack, false);
          } catch {
            // The capture was stopped locally; any remaining publication is best-effort cleanup.
          }
          localTrack.stop();
          return;
        }
        publishedTracksRef.current.push(localTrack);
        if (localTracks.some((captureTrack) => captureTrack.mediaStreamTrack.readyState !== 'live')) {
          await stopCapture(track, 'The screen capture ended. Sharing has stopped.');
          return;
        }
      }

      changePhase('sharing');
    } catch (cause) {
      let rollbackFailed = false;
      for (const publishedTrack of [...publishedTracksRef.current]) {
        try {
          await room.localParticipant.unpublishTrack(publishedTrack, false);
          publishedTracksRef.current = publishedTracksRef.current.filter((entry) => entry !== publishedTrack);
        } catch {
          rollbackFailed = true;
        }
      }

      if (rollbackFailed) {
        if (localTrackRef.current === track) {
          await stopCapture(track, roomScreenShareErrorMessage(cause));
        } else if (mountedRef.current) {
          setError(roomScreenShareStopErrorMessage());
        }
        return;
      }

      if (localTrackRef.current !== track || operationRef.current !== operation) {
        return;
      }

      changePhase('previewing');
      setError(roomScreenShareErrorMessage(cause));
    }
  }, [changePhase, room, stopCapture]);

  const stopSharing = useCallback(() => {
    const track = localTrackRef.current;
    if (track) void stopCapture(track);
  }, [stopCapture]);

  useEffect(() => {
    mountedRef.current = true;

    const onDisconnected = () => {
      const track = localTrackRef.current;
      if (track) void stopCapture(track);
      else if (phaseRef.current === 'requesting') {
        operationRef.current += 1;
        captureProfileRef.current = null;
        setCaptureProfile(null);
        changePhase('off');
      }
    };

    room.on(RoomEvent.Disconnected, onDisconnected);

    const existingTrack = localTrackRef.current;
    if (existingTrack && existingTrack.mediaStreamTrack.readyState !== 'live') {
      void stopCapture(existingTrack);
    }

    return () => {
      mountedRef.current = false;
      room.off(RoomEvent.Disconnected, onDisconnected);

      const track = localTrackRef.current;
      if (track) void stopCapture(track);
      else {
        operationRef.current += 1;
        phaseRef.current = 'off';
      }
    };
  }, [changePhase, room, stopCapture]);

  return {
    phase,
    previewTrack,
    captureProfile,
    audioRequested,
    hasScreenAudio,
    remoteScreenTracks,
    error,
    startPreview,
    publishPreview,
    cancelPreview,
    stopSharing,
  };
}
