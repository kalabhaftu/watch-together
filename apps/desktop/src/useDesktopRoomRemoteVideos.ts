import { useEffect, useState } from 'react';
import {
  Track,
  type Room,
  type RemoteParticipant,
  type RemoteVideoTrack,
} from 'livekit-client';
import {
  registerDesktopRoomVideoEvents,
  type DesktopRoomRemoteVideo,
} from './desktop-room-media-livekit';

function participantName(participant: RemoteParticipant): string {
  return participant.name?.trim() || 'Room member';
}

function currentRemoteVideos(room: Room): DesktopRoomRemoteVideo[] {
  const entries: DesktopRoomRemoteVideo[] = [];
  for (const participant of room.remoteParticipants.values()) {
    for (const source of [Track.Source.Camera, Track.Source.ScreenShare] as const) {
      const publication = participant.getTrackPublication(source);
      if (!publication?.isSubscribed || !publication.videoTrack) continue;
      const track = publication.videoTrack as RemoteVideoTrack;
      entries.push({
        key: `${participant.identity}-${track.sid}`,
        participantId: participant.identity,
        participantName: participantName(participant),
        source: source === Track.Source.Camera ? 'camera' : 'screen',
        track,
      });
    }
  }
  return entries;
}

export function useDesktopRoomRemoteVideos(room: Room | null, enabled: boolean) {
  const [storedVideos, setStoredVideos] = useState<DesktopRoomRemoteVideo[]>([]);

  useEffect(() => {
    if (!room || !enabled) {
      setStoredVideos([]);
      return;
    }

    let active = true;
    setStoredVideos(currentRemoteVideos(room));
    const unregister = registerDesktopRoomVideoEvents(room, {
      onSubscribed: (entry) => {
        if (!active) return;
        setStoredVideos((current) => [...current.filter((item) => item.key !== entry.key), entry]);
      },
      onUnsubscribed: (track) => {
        if (!active) return;
        setStoredVideos((current) => current.filter((entry) => entry.track !== track));
      },
      onParticipantDisconnected: (participantId) => {
        if (!active) return;
        setStoredVideos((current) => current.filter((entry) => entry.participantId !== participantId));
      },
    });

    return () => {
      active = false;
      unregister();
    };
  }, [enabled, room]);

  return enabled && room ? storedVideos : [];
}
