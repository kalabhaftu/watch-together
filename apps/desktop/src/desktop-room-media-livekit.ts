import {
  Room,
  RoomEvent,
  Track,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteVideoTrack,
} from 'livekit-client';
import type { ScreenShareQualityProfile } from '../../../packages/contracts/screen-share-quality';

export type DesktopRoomMediaSource = 'camera' | 'screen' | 'screen-audio';

export type DesktopRoomRemoteVideo = {
  key: string;
  participantId: string;
  participantName: string;
  source: 'camera' | 'screen';
  track: RemoteVideoTrack;
};

type DesktopRoomVideoHandlers = {
  onSubscribed(entry: DesktopRoomRemoteVideo): void;
  onUnsubscribed(track: RemoteVideoTrack): void;
  onParticipantDisconnected(participantId: string): void;
};

function readParticipantName(participant: RemoteParticipant): string {
  return participant.name?.trim() || 'Room member';
}

function readVideoSource(track: Track): DesktopRoomRemoteVideo['source'] | null {
  if (track.kind !== Track.Kind.Video) return null;
  if (track.source === Track.Source.Camera) return 'camera';
  if (track.source === Track.Source.ScreenShare) return 'screen';
  return null;
}

export function registerDesktopRoomVideoEvents(room: Room, handlers: DesktopRoomVideoHandlers): () => void {
  const onSubscribed = (
    track: RemoteTrack,
    _publication: unknown,
    participant: RemoteParticipant,
  ) => {
    const source = readVideoSource(track);
    if (!source) return;
    const videoTrack = track as RemoteVideoTrack;
    handlers.onSubscribed({
      key: `${participant.identity}-${videoTrack.sid}`,
      participantId: participant.identity,
      participantName: readParticipantName(participant),
      source,
      track: videoTrack,
    });
  };

  const onUnsubscribed = (track: Track) => {
    if (readVideoSource(track)) handlers.onUnsubscribed(track as RemoteVideoTrack);
  };

  const onParticipantDisconnected = (participant: RemoteParticipant) => {
    handlers.onParticipantDisconnected(participant.identity);
  };

  room.on(RoomEvent.TrackSubscribed, onSubscribed);
  room.on(RoomEvent.TrackUnsubscribed, onUnsubscribed);
  room.on(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);

  return () => {
    room.off(RoomEvent.TrackSubscribed, onSubscribed);
    room.off(RoomEvent.TrackUnsubscribed, onUnsubscribed);
    room.off(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
  };
}

export async function publishDesktopRoomMediaTrack(
  room: Room,
  mediaTrack: MediaStreamTrack,
  source: DesktopRoomMediaSource,
  screenProfile?: ScreenShareQualityProfile,
): Promise<void> {
  if ((source === 'camera' || source === 'screen') && mediaTrack.kind !== 'video') {
    throw new Error('A video capture track is required for this room video source.');
  }
  if (source === 'screen-audio' && mediaTrack.kind !== 'audio') {
    throw new Error('An audio capture track is required for shared screen audio.');
  }

  if (source === 'camera') {
    await room.localParticipant.publishTrack(mediaTrack, { source: Track.Source.Camera });
    return;
  }
  if (source === 'screen') {
    if (!screenProfile) throw new Error('A screen-share quality profile is required.');
    await room.localParticipant.publishTrack(mediaTrack, {
      source: Track.Source.ScreenShare,
      screenShareEncoding: {
        maxBitrate: screenProfile.maxBitrate,
        maxFramerate: screenProfile.maxFrameRate,
      },
    });
    return;
  }
  await room.localParticipant.publishTrack(mediaTrack, { source: Track.Source.ScreenShareAudio });
}

export async function unpublishDesktopRoomMediaTrack(room: Room, track: MediaStreamTrack): Promise<void> {
  try {
    await room.localParticipant.unpublishTrack(track, true);
  } catch {
    try { track.stop(); } catch { /* Continue releasing the remaining capture tracks. */ }
  }
}
