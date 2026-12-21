'use client';

import { useEffect, useState } from 'react';
import {
  RoomEvent,
  Track,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteVideoTrack,
  type Room,
  type TrackPublication,
} from 'livekit-client';

export type RoomRemoteCameraTrack = {
  key: string;
  participantId: string;
  participantName: string;
  track: RemoteVideoTrack;
};

function participantName(participant: RemoteParticipant) {
  return participant.name?.trim() || 'Room member';
}

function readRemoteCameraTracks(room: Room): RoomRemoteCameraTrack[] {
  const tracks: RoomRemoteCameraTrack[] = [];
  for (const participant of room.remoteParticipants.values()) {
    for (const publication of participant.videoTrackPublications.values()) {
      const track = publication.videoTrack;
      if (!publication.isSubscribed || publication.isMuted || track?.source !== Track.Source.Camera) continue;
      tracks.push({
        key: publication.trackSid,
        participantId: participant.identity,
        participantName: participantName(participant),
        track: track as RemoteVideoTrack,
      });
    }
  }
  return tracks;
}

export function useRoomRemoteCameraTracks(room: Room) {
  const [tracks, setTracks] = useState<RoomRemoteCameraTrack[]>([]);

  useEffect(() => {
    let mounted = true;
    const syncTracks = () => {
      if (mounted) setTracks(readRemoteCameraTracks(room));
    };
    const onCameraChanged = (track: RemoteTrack | TrackPublication) => {
      if (track.source === Track.Source.Camera && !track.isLocal) syncTracks();
    };
    const onTrackUnsubscribed = (track: RemoteTrack) => {
      if (!mounted || track.kind !== Track.Kind.Video || track.source !== Track.Source.Camera) return;
      setTracks((current) => current.filter((entry) => entry.track !== track));
    };
    const onParticipantDisconnected = (participant: RemoteParticipant) => {
      if (!mounted) return;
      setTracks((current) => current.filter((entry) => entry.participantId !== participant.identity));
    };

    room.on(RoomEvent.TrackSubscribed, onCameraChanged);
    room.on(RoomEvent.TrackMuted, onCameraChanged);
    room.on(RoomEvent.TrackUnmuted, onCameraChanged);
    room.on(RoomEvent.TrackUnsubscribed, onTrackUnsubscribed);
    room.on(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
    syncTracks();

    return () => {
      mounted = false;
      room.off(RoomEvent.TrackSubscribed, onCameraChanged);
      room.off(RoomEvent.TrackMuted, onCameraChanged);
      room.off(RoomEvent.TrackUnmuted, onCameraChanged);
      room.off(RoomEvent.TrackUnsubscribed, onTrackUnsubscribed);
      room.off(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
    };
  }, [room]);

  return tracks;
}
