'use client';

import { useEffect, useRef, useState } from 'react';
import {
  RoomEvent,
  Track,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
  type RemoteVideoTrack,
  type Room,
  type TrackPublication,
} from 'livekit-client';

export type RoomRemoteScreenShareTrack = {
  key: string;
  participantId: string;
  participantName: string;
  track: RemoteVideoTrack;
};

function participantName(participant: RemoteParticipant): string {
  return participant.name?.trim() || 'Room member';
}

function readRemoteScreenShareTracks(room: Room): RoomRemoteScreenShareTrack[] {
  const tracks: RoomRemoteScreenShareTrack[] = [];
  for (const participant of room.remoteParticipants.values()) {
    for (const publication of participant.videoTrackPublications.values()) {
      const track = publication.videoTrack;
      if (
        publication.source !== Track.Source.ScreenShare ||
        !publication.isSubscribed ||
        publication.isMuted ||
        !track ||
        track.source !== Track.Source.ScreenShare
      ) continue;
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

export function useRoomRemoteScreenShareTracks(room: Room): RoomRemoteScreenShareTrack[] {
  const [tracks, setTracks] = useState<RoomRemoteScreenShareTrack[]>([]);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    const syncTracks = () => {
      if (mountedRef.current) setTracks(readRemoteScreenShareTracks(room));
    };
    const onTrackSubscribed = (
      track: RemoteTrack,
      publication: RemoteTrackPublication,
    ) => {
      if (track.kind === Track.Kind.Video && publication.source === Track.Source.ScreenShare) syncTracks();
    };
    const onTrackMuted = (publication: TrackPublication) => {
      if (publication.source === Track.Source.ScreenShare) syncTracks();
    };
    const onTrackUnsubscribed = (track: RemoteTrack) => {
      if (!mountedRef.current || track.kind !== Track.Kind.Video || track.source !== Track.Source.ScreenShare) return;
      setTracks((current) => current.filter((entry) => entry.track !== track));
    };
    const onParticipantDisconnected = (participant: RemoteParticipant) => {
      if (!mountedRef.current) return;
      setTracks((current) => current.filter((entry) => entry.participantId !== participant.identity));
    };
    const onDisconnected = () => {
      if (mountedRef.current) setTracks([]);
    };

    room.on(RoomEvent.TrackSubscribed, onTrackSubscribed);
    room.on(RoomEvent.TrackMuted, onTrackMuted);
    room.on(RoomEvent.TrackUnmuted, onTrackMuted);
    room.on(RoomEvent.TrackUnsubscribed, onTrackUnsubscribed);
    room.on(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
    room.on(RoomEvent.Disconnected, onDisconnected);
    syncTracks();

    return () => {
      mountedRef.current = false;
      room.off(RoomEvent.TrackSubscribed, onTrackSubscribed);
      room.off(RoomEvent.TrackMuted, onTrackMuted);
      room.off(RoomEvent.TrackUnmuted, onTrackMuted);
      room.off(RoomEvent.TrackUnsubscribed, onTrackUnsubscribed);
      room.off(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
      room.off(RoomEvent.Disconnected, onDisconnected);
    };
  }, [room]);

  return tracks;
}
