'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  RoomEvent,
  Track,
  type LocalTrack,
  type LocalVideoTrack,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
  type RemoteVideoTrack,
  type Room,
} from 'livekit-client';
import { roomScreenShareErrorMessage, roomScreenShareStopErrorMessage } from './room-screen-share-errors';

export type RoomRemoteScreenShareTrack = {
  key: string;
  participantId: string;
  participantName: string;
  track: RemoteVideoTrack;
};

export type RoomScreenSharePhase = 'off' | 'requesting' | 'previewing' | 'publishing' | 'sharing';

function participantName(participant: RemoteParticipant): string {
  return participant.name?.trim() || 'Room member';
}

function readRemoteScreenShareTracks(room: Room): RoomRemoteScreenShareTrack[] {
  const tracks: RoomRemoteScreenShareTrack[] = [];
  for (const participant of room.remoteParticipants.values()) {
    const publication = participant.getTrackPublication(Track.Source.ScreenShare);
    const track = publication?.videoTrack;
    if (!publication?.isSubscribed || !track || track.source !== Track.Source.ScreenShare) continue;
    tracks.push({
      key: publication.trackSid,
      participantId: participant.identity,
      participantName: participantName(participant),
      track: track as RemoteVideoTrack,
    });
  }
  return tracks;
}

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
  const [audioRequested, setAudioRequested] = useState(false);
  const [hasScreenAudio, setHasScreenAudio] = useState(false);
  const [remoteScreenTracks, setRemoteScreenTracks] = useState<RoomRemoteScreenShareTrack[]>([]);
  const [error, setError] = useState('');
  const mountedRef = useRef(false);
  const phaseRef = useRef<RoomScreenSharePhase>('off');
  const operationRef = useRef(0);
  const localTrackRef = useRef<LocalVideoTrack | null>(null);
  const localTracksRef = useRef<LocalTrack[]>([]);
  const publishedTracksRef = useRef<LocalTrack[]>([]);
  const endedListenersRef = useRef(new Map<LocalTrack, () => void>());

  const changePhase = useCallback((next: RoomScreenSharePhase) => {
    phaseRef.current = next;
    if (mountedRef.current) setPhase(next);
  }, []);

  const stopCapture = useCallback(async (track: LocalVideoTrack, endMessage?: string) => {
    if (localTrackRef.current !== track) return;

    const localTracks = localTracksRef.current;
    const publishedTracks = publishedTracksRef.current;
    localTrackRef.current = null;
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

  const startPreview = useCallback(async (includeAudio: boolean) => {
    if (!mountedRef.current || phaseRef.current !== 'off') return;

    const operation = ++operationRef.current;
    setError('');
    changePhase('requesting');
    let createdTracks: LocalTrack[] = [];

    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        throw Object.assign(new Error('Screen capture is unavailable'), { name: 'MediaUnavailableError' });
      }

      // Keep this call directly on the click path: the browser requires user activation.
      createdTracks = await room.localParticipant.createScreenTracks({
        audio: includeAudio,
        systemAudio: includeAudio ? 'include' : 'exclude',
      });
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

        await room.localParticipant.publishTrack(localTrack, { source });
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

    const syncRemoteTracks = () => {
      if (mountedRef.current) setRemoteScreenTracks(readRemoteScreenShareTracks(room));
    };
    const onTrackSubscribed = (
      track: RemoteTrack,
      _publication: RemoteTrackPublication,
      participant: RemoteParticipant,
    ) => {
      if (
        track.kind !== Track.Kind.Video ||
        track.source !== Track.Source.ScreenShare ||
        !mountedRef.current
      ) return;

      const videoTrack = track as RemoteVideoTrack;
      setRemoteScreenTracks((current) => [
        ...current.filter((entry) => entry.track !== videoTrack),
        {
          key: videoTrack.sid ?? `${participant.identity}-screen-share`,
          participantId: participant.identity,
          participantName: participantName(participant),
          track: videoTrack,
        },
      ]);
    };
    const onTrackUnsubscribed = (track: RemoteTrack) => {
      if (!mountedRef.current || track.kind !== Track.Kind.Video || track.source !== Track.Source.ScreenShare) return;
      setRemoteScreenTracks((current) => current.filter((entry) => entry.track !== track));
    };
    const onParticipantDisconnected = (participant: RemoteParticipant) => {
      if (!mountedRef.current) return;
      setRemoteScreenTracks((current) => current.filter((entry) => entry.participantId !== participant.identity));
    };
    const onDisconnected = () => {
      const track = localTrackRef.current;
      if (track) void stopCapture(track);
      else if (phaseRef.current === 'requesting') {
        operationRef.current += 1;
        changePhase('off');
      }
      if (mountedRef.current) setRemoteScreenTracks([]);
    };

    room.on(RoomEvent.TrackSubscribed, onTrackSubscribed);
    room.on(RoomEvent.TrackUnsubscribed, onTrackUnsubscribed);
    room.on(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
    room.on(RoomEvent.Disconnected, onDisconnected);
    syncRemoteTracks();

    const existingTrack = localTrackRef.current;
    if (existingTrack && existingTrack.mediaStreamTrack.readyState !== 'live') {
      void stopCapture(existingTrack);
    }

    return () => {
      mountedRef.current = false;
      room.off(RoomEvent.TrackSubscribed, onTrackSubscribed);
      room.off(RoomEvent.TrackUnsubscribed, onTrackUnsubscribed);
      room.off(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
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
