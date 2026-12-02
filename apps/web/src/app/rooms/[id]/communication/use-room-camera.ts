'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Room,
  RoomEvent,
  Track,
  type LocalTrackPublication,
  type LocalVideoTrack,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
  type RemoteVideoTrack,
  type VideoCaptureOptions,
} from 'livekit-client';
import { roomCameraErrorMessage } from './room-camera-errors';

export type RoomRemoteCameraTrack = {
  key: string;
  participantId: string;
  participantName: string;
  track: RemoteVideoTrack;
};

function participantName(participant: RemoteParticipant): string {
  return participant.name?.trim() || 'Room member';
}

function readRemoteCameraTracks(room: Room): RoomRemoteCameraTrack[] {
  const tracks: RoomRemoteCameraTrack[] = [];
  for (const participant of room.remoteParticipants.values()) {
    const publication = participant.getTrackPublication(Track.Source.Camera);
    const track = publication?.videoTrack;
    if (!publication?.isSubscribed || !track || track.source !== Track.Source.Camera) continue;
    tracks.push({
      key: publication.trackSid,
      participantId: participant.identity,
      participantName: participantName(participant),
      track: track as RemoteVideoTrack,
    });
  }
  return tracks;
}

export function useRoomCamera(room: Room) {
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [localCameraTrack, setLocalCameraTrack] = useState<LocalVideoTrack | null>(null);
  const [remoteCameraTracks, setRemoteCameraTracks] = useState<RoomRemoteCameraTrack[]>([]);
  const [switchingCamera, setSwitchingCamera] = useState(false);
  const [error, setError] = useState('');
  const mountedRef = useRef(false);
  const switchingRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;

    const syncRemoteTracks = () => {
      if (mountedRef.current) setRemoteCameraTracks(readRemoteCameraTracks(room));
    };
    const onTrackSubscribed = (track: RemoteTrack, _publication: RemoteTrackPublication, participant: RemoteParticipant) => {
      if (track.kind !== Track.Kind.Video || track.source !== Track.Source.Camera || !mountedRef.current) return;
      const videoTrack = track as RemoteVideoTrack;
      setRemoteCameraTracks((current) => [
        ...current.filter((entry) => entry.track !== videoTrack),
        {
          key: videoTrack.sid ?? `${participant.identity}-camera`,
          participantId: participant.identity,
          participantName: participantName(participant),
          track: videoTrack,
        },
      ]);
    };
    const onTrackUnsubscribed = (track: RemoteTrack) => {
      if (!mountedRef.current || track.kind !== Track.Kind.Video) return;
      setRemoteCameraTracks((current) => current.filter((entry) => entry.track !== track));
    };
    const onParticipantDisconnected = (participant: RemoteParticipant) => {
      if (!mountedRef.current) return;
      setRemoteCameraTracks((current) => current.filter((entry) => entry.participantId !== participant.identity));
    };
    const onLocalTrackPublished = (publication: LocalTrackPublication) => {
      if (publication.source !== Track.Source.Camera || !mountedRef.current) return;
      const track = publication.videoTrack;
      if (track) setLocalCameraTrack(track as LocalVideoTrack);
      setCameraEnabled(Boolean(track && !publication.isMuted));
    };
    const onLocalTrackUnpublished = (publication: LocalTrackPublication) => {
      if (publication.source !== Track.Source.Camera || !mountedRef.current) return;
      setLocalCameraTrack(null);
      setCameraEnabled(false);
    };

    room.on(RoomEvent.TrackSubscribed, onTrackSubscribed);
    room.on(RoomEvent.TrackUnsubscribed, onTrackUnsubscribed);
    room.on(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
    room.on(RoomEvent.LocalTrackPublished, onLocalTrackPublished);
    room.on(RoomEvent.LocalTrackUnpublished, onLocalTrackUnpublished);
    syncRemoteTracks();

    const localPublication = room.localParticipant.getTrackPublication(Track.Source.Camera);
    const localTrack = localPublication?.videoTrack;
    if (localTrack && !localPublication?.isMuted) {
      setLocalCameraTrack(localTrack as LocalVideoTrack);
      setCameraEnabled(true);
    }

    return () => {
      mountedRef.current = false;
      room.off(RoomEvent.TrackSubscribed, onTrackSubscribed);
      room.off(RoomEvent.TrackUnsubscribed, onTrackUnsubscribed);
      room.off(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
      room.off(RoomEvent.LocalTrackPublished, onLocalTrackPublished);
      room.off(RoomEvent.LocalTrackUnpublished, onLocalTrackUnpublished);
    };
  }, [room]);

  useEffect(() => {
    if (!localCameraTrack) return;
    const mediaTrack = localCameraTrack.mediaStreamTrack;
    const onEnded = () => {
      if (!mountedRef.current) return;
      setLocalCameraTrack(null);
      setCameraEnabled(false);
      if (room.localParticipant.isCameraEnabled) {
        setError('Camera access ended. Check the camera connection or browser permission, then turn it on again.');
      }
    };
    mediaTrack.addEventListener('ended', onEnded);
    return () => mediaTrack.removeEventListener('ended', onEnded);
  }, [localCameraTrack, room]);

  const setCamera = useCallback(async (enable: boolean, captureOptions?: VideoCaptureOptions) => {
    if (switchingRef.current) return;
    switchingRef.current = true;
    setSwitchingCamera(true);
    setError('');

    try {
      if (enable && !navigator.mediaDevices?.getUserMedia) {
        throw Object.assign(new Error('Media capture unavailable'), { name: 'MediaUnavailableError' });
      }
      await room.localParticipant.setCameraEnabled(enable, enable ? captureOptions : undefined);
      if (!mountedRef.current) return;

      const publication = room.localParticipant.getTrackPublication(Track.Source.Camera);
      const track = publication?.videoTrack;
      const active = room.localParticipant.isCameraEnabled;
      if (enable && (!active || !track)) {
        setLocalCameraTrack(null);
        setCameraEnabled(false);
        setError('The camera could not start. Check that it is connected and available, then try again.');
        return false;
      }
      setLocalCameraTrack(active && track ? track as LocalVideoTrack : null);
      setCameraEnabled(active);
      return active === enable;
    } catch (cause) {
      if (!enable) {
        room.localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack?.stop();
      }
      if (!mountedRef.current) return;
      setLocalCameraTrack(null);
      setCameraEnabled(false);
      setError(roomCameraErrorMessage(cause));
      return false;
    } finally {
      switchingRef.current = false;
      if (mountedRef.current) setSwitchingCamera(false);
    }
  }, [room]);

  const toggleCamera = useCallback(
    (captureOptions?: VideoCaptureOptions) => setCamera(!cameraEnabled, captureOptions),
    [cameraEnabled, setCamera],
  );
  const turnCameraOff = useCallback(() => setCamera(false), [setCamera]);

  return {
    cameraEnabled,
    localCameraTrack,
    remoteCameraTracks,
    switchingCamera,
    error,
    toggleCamera,
    turnCameraOff,
  };
}
