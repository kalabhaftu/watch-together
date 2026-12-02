'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  RoomEvent,
  Track,
  type LocalTrack,
  type LocalTrackPublication,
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
  const [remoteScreenTracks, setRemoteScreenTracks] = useState<RoomRemoteScreenShareTrack[]>([]);
  const [error, setError] = useState('');
  const mountedRef = useRef(false);
  const phaseRef = useRef<RoomScreenSharePhase>('off');
  const operationRef = useRef(0);
  const localTrackRef = useRef<LocalVideoTrack | null>(null);
  const publishedRef = useRef(false);
  const endedListenerRef = useRef<(() => void) | null>(null);

  const changePhase = useCallback((next: RoomScreenSharePhase) => {
    phaseRef.current = next;
    if (mountedRef.current) setPhase(next);
  }, []);

  const stopCapture = useCallback(async (track: LocalVideoTrack) => {
    if (localTrackRef.current !== track) return;

    const wasPublished = publishedRef.current;
    localTrackRef.current = null;
    publishedRef.current = false;
    operationRef.current += 1;

    const endedListener = endedListenerRef.current;
    endedListenerRef.current = null;
    if (endedListener) track.mediaStreamTrack.removeEventListener('ended', endedListener);

    try {
      track.stop();
    } catch {
      // The source may already have ended in the browser.
    }

    if (mountedRef.current) {
      setPreviewTrack(null);
      setError('');
    }
    changePhase('off');

    if (wasPublished) {
      try {
        await room.localParticipant.unpublishTrack(track, false);
      } catch {
        if (mountedRef.current) setError(roomScreenShareStopErrorMessage());
      }
    }
  }, [changePhase, room]);

  const cancelPreview = useCallback(() => {
    setError('');
    const track = localTrackRef.current;
    if (track && !publishedRef.current) void stopCapture(track);
  }, [stopCapture]);

  const startPreview = useCallback(async () => {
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
      createdTracks = await room.localParticipant.createScreenTracks({ audio: false });
      const candidate = createdTracks.find(
        (track) => track.kind === Track.Kind.Video && track.source === Track.Source.ScreenShare,
      );
      if (!candidate) {
        throw Object.assign(new Error('No screen video track was created'), { name: 'TrackInvalidError' });
      }

      const videoTrack = candidate as LocalVideoTrack;
      stopTracks(createdTracks.filter((track) => track !== candidate));
      if (operationRef.current !== operation || !mountedRef.current) {
        videoTrack.stop();
        return;
      }
      if (videoTrack.mediaStreamTrack.readyState !== 'live') {
        videoTrack.stop();
        throw Object.assign(new Error('Screen capture ended before preview'), { name: 'TrackEndedError' });
      }

      localTrackRef.current = videoTrack;
      publishedRef.current = false;
      const onEnded = () => void stopCapture(videoTrack);
      endedListenerRef.current = onEnded;
      videoTrack.mediaStreamTrack.addEventListener('ended', onEnded, { once: true });
      if (!mountedRef.current || operationRef.current !== operation) {
        void stopCapture(videoTrack);
        return;
      }

      if (videoTrack.mediaStreamTrack.readyState !== 'live') {
        void stopCapture(videoTrack);
        if (mountedRef.current) setError('The screen capture ended before the preview started. Choose a screen to try again.');
        return;
      }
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
    if (track.mediaStreamTrack.readyState !== 'live') {
      await stopCapture(track);
      if (mountedRef.current) setError('The screen capture ended. Choose a screen to start a new preview.');
      return;
    }

    const operation = ++operationRef.current;
    setError('');
    changePhase('publishing');
    try {
      await room.localParticipant.publishTrack(track, { source: Track.Source.ScreenShare });
      if (localTrackRef.current === track) publishedRef.current = true;
      if (
        !mountedRef.current ||
        localTrackRef.current !== track ||
        operationRef.current !== operation ||
        track.mediaStreamTrack.readyState !== 'live'
      ) {
        if (localTrackRef.current === track) {
          await stopCapture(track);
        } else {
          try {
            await room.localParticipant.unpublishTrack(track, false);
          } catch {
            // The capture was stopped locally; any remaining publication is best-effort cleanup.
          }
          track.stop();
        }
        return;
      }

      changePhase('sharing');
    } catch (cause) {
      if (localTrackRef.current !== track || operationRef.current !== operation) {
        try {
          await room.localParticipant.unpublishTrack(track, false);
        } catch {
          // There is no active preview to restore after cancellation or capture end.
        }
        track.stop();
        return;
      }

      publishedRef.current = false;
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
    const onLocalTrackUnpublished = (publication: LocalTrackPublication) => {
      const track = localTrackRef.current;
      if (
        publication.source === Track.Source.ScreenShare &&
        track &&
        publication.track === track
      ) void stopCapture(track);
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
    room.on(RoomEvent.LocalTrackUnpublished, onLocalTrackUnpublished);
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
      room.off(RoomEvent.LocalTrackUnpublished, onLocalTrackUnpublished);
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
    remoteScreenTracks,
    error,
    startPreview,
    publishPreview,
    cancelPreview,
    stopSharing,
  };
}
