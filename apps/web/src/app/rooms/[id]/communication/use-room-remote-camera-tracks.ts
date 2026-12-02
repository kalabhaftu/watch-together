'use client';

import { useEffect, useState } from 'react';
import {
  RoomEvent,
  Track,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
  type RemoteVideoTrack,
  type Room,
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

export function useRoomRemoteCameraTracks(room: Room) {
  const [tracks, setTracks] = useState<RoomRemoteCameraTrack[]>([]);

  useEffect(() => {
    let mounted = true;
    const syncTracks = () => {
      if (mounted) setTracks(readRemoteCameraTracks(room));
    };
    const onTrackSubscribed = (
      track: RemoteTrack,
      _publication: RemoteTrackPublication,
      participant: RemoteParticipant,
    ) => {
      if (!mounted || track.kind !== Track.Kind.Video || track.source !== Track.Source.Camera) return;
      const videoTrack = track as RemoteVideoTrack;
      setTracks((current) => [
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
      if (!mounted || track.kind !== Track.Kind.Video || track.source !== Track.Source.Camera) return;
      setTracks((current) => current.filter((entry) => entry.track !== track));
    };
    const onParticipantDisconnected = (participant: RemoteParticipant) => {
      if (!mounted) return;
      setTracks((current) => current.filter((entry) => entry.participantId !== participant.identity));
    };

    room.on(RoomEvent.TrackSubscribed, onTrackSubscribed);
    room.on(RoomEvent.TrackUnsubscribed, onTrackUnsubscribed);
    room.on(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
    syncTracks();

    return () => {
      mounted = false;
      room.off(RoomEvent.TrackSubscribed, onTrackSubscribed);
      room.off(RoomEvent.TrackUnsubscribed, onTrackUnsubscribed);
      room.off(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
    };
  }, [room]);

  return tracks;
}
