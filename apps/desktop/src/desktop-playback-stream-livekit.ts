import {
  Room,
  RoomEvent,
  Track,
  type RemoteAudioTrack,
  type RemoteVideoTrack,
} from 'livekit-client';

type PlaybackStreamPublishOptions = NonNullable<Parameters<Room['localParticipant']['publishTrack']>[1]>;

export type PlaybackStreamRoomHandlers = {
  onVideoTrackSubscribed(track: RemoteVideoTrack): void;
  onAudioTrackSubscribed(track: RemoteAudioTrack): void;
  onVideoTrackUnsubscribed(track: RemoteVideoTrack): void;
  onAudioTrackUnsubscribed(track: RemoteAudioTrack): void;
  onReconnecting(): void;
  onReconnected(): void;
  onAudioPlaybackStatusChanged(): void;
  onDisconnected(): void;
};

export function createPlaybackStreamRoom(): Room {
  return new Room({ adaptiveStream: true, dynacast: true });
}

export function registerPlaybackStreamRoomHandlers(room: Room, handlers: PlaybackStreamRoomHandlers): void {
  room.on(RoomEvent.TrackSubscribed, (track) => {
    if (track.kind === Track.Kind.Video && track.source === Track.Source.ScreenShare) {
      handlers.onVideoTrackSubscribed(track as RemoteVideoTrack);
    } else if (track.kind === Track.Kind.Audio && track.source === Track.Source.ScreenShareAudio) {
      handlers.onAudioTrackSubscribed(track as RemoteAudioTrack);
    }
  });
  room.on(RoomEvent.TrackUnsubscribed, (track) => {
    if (track.kind === Track.Kind.Video && track.source === Track.Source.ScreenShare) {
      handlers.onVideoTrackUnsubscribed(track as RemoteVideoTrack);
    } else if (track.kind === Track.Kind.Audio && track.source === Track.Source.ScreenShareAudio) {
      handlers.onAudioTrackUnsubscribed(track as RemoteAudioTrack);
    }
  });
  room.on(RoomEvent.Reconnecting, handlers.onReconnecting);
  room.on(RoomEvent.Reconnected, handlers.onReconnected);
  room.on(RoomEvent.AudioPlaybackStatusChanged, handlers.onAudioPlaybackStatusChanged);
  room.on(RoomEvent.Disconnected, handlers.onDisconnected);
}

export function readPlaybackStreamRemoteTracks(room: Room): {
  video: RemoteVideoTrack | null;
  audio: RemoteAudioTrack | null;
} {
  let video: RemoteVideoTrack | null = null;
  let audio: RemoteAudioTrack | null = null;
  for (const participant of room.remoteParticipants.values()) {
    const videoPublication = participant.getTrackPublication(Track.Source.ScreenShare);
    if (videoPublication?.isSubscribed && videoPublication.videoTrack?.source === Track.Source.ScreenShare) {
      video = videoPublication.videoTrack as RemoteVideoTrack;
    }
    const audioPublication = participant.getTrackPublication(Track.Source.ScreenShareAudio);
    if (audioPublication?.isSubscribed && audioPublication.audioTrack?.source === Track.Source.ScreenShareAudio) {
      audio = audioPublication.audioTrack as RemoteAudioTrack;
    }
  }
  return { video, audio };
}

export function publishPlaybackStreamTrack(room: Room, track: MediaStreamTrack) {
  return room.localParticipant.publishTrack(track, playbackStreamPublishOptions(track));
}

function playbackStreamPublishOptions(track: MediaStreamTrack): PlaybackStreamPublishOptions {
  if (track.kind === 'video') {
    return {
      source: Track.Source.ScreenShare,
      screenShareEncoding: { maxBitrate: 600_000, maxFramerate: 15 },
    };
  }
  return { source: Track.Source.ScreenShareAudio };
}

export async function unlockPlaybackStreamAudio(room: Room): Promise<boolean> {
  await room.startAudio();
  return room.canPlaybackAudio;
}
