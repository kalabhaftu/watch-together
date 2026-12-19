import type { Dispatch, SetStateAction } from 'react';
import {
  RoomEvent,
  Track,
  type RemoteAudioTrack,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
  type Participant,
  type Room,
} from 'livekit-client';

export type RoomAudioParticipant = {
  identity: string;
  displayName: string;
};

export type RoomRemoteAudioTrack = {
  key: string;
  participantId: string;
  participantName: string;
  track: RemoteAudioTrack;
};

type RoomAudioParticipantEventOptions = {
  isAttemptCurrent(): boolean;
  nextTrackKey(): number;
  setParticipants: Dispatch<SetStateAction<RoomAudioParticipant[]>>;
  setRemoteTracks: Dispatch<SetStateAction<RoomRemoteAudioTrack[]>>;
  setActiveSpeakerIdentities: Dispatch<SetStateAction<Set<string>>>;
  isVoiceConnected(): boolean;
};

function participantName(participant: RemoteParticipant): string {
  return participant.name?.trim() || 'Room member';
}

export function readRoomAudioParticipants(room: Room): RoomAudioParticipant[] {
  return Array.from(room.remoteParticipants.values(), (participant) => ({
    identity: participant.identity,
    displayName: participantName(participant),
  }));
}

export function readActiveSpeakerIdentities(room: Room): Set<string> {
  return new Set(room.activeSpeakers.map((participant) => participant.identity));
}

export function bindRoomAudioParticipantEvents(
  room: Room,
  options: RoomAudioParticipantEventOptions,
): () => void {
  let detached = false;
  const updateRoster = () => {
    if (options.isAttemptCurrent()) options.setParticipants(readRoomAudioParticipants(room));
  };
  const onParticipantConnected = () => updateRoster();
  const onParticipantDisconnected = (participant: RemoteParticipant) => {
    updateRoster();
    options.setRemoteTracks((current) => current.filter((entry) => entry.participantId !== participant.identity));
    if (!options.isAttemptCurrent()) return;
    options.setActiveSpeakerIdentities((current) => {
      if (!current.has(participant.identity)) return current;
      const next = new Set(current);
      next.delete(participant.identity);
      return next;
    });
  };
  const onActiveSpeakersChanged = (speakers: Participant[]) => {
    if (!options.isAttemptCurrent() || !options.isVoiceConnected()) return;
    options.setActiveSpeakerIdentities(new Set(speakers.map((participant) => participant.identity)));
  };
  const onTrackSubscribed = (
    track: RemoteTrack,
    _publication: RemoteTrackPublication,
    participant: RemoteParticipant,
  ) => {
    if (track.kind !== Track.Kind.Audio || !options.isAttemptCurrent()) return;
    const audioTrack = track as RemoteAudioTrack;
    const key = `${participant.identity}-${options.nextTrackKey()}`;
    options.setRemoteTracks((current) => [...current.filter((entry) => entry.track !== audioTrack), {
      key,
      participantId: participant.identity,
      participantName: participantName(participant),
      track: audioTrack,
    }]);
    updateRoster();
  };
  const onTrackUnsubscribed = (
    track: Track,
    _publication: RemoteTrackPublication,
    _participant: RemoteParticipant,
  ) => {
    options.setRemoteTracks((current) => current.filter((entry) => entry.track !== track));
  };

  room.on(RoomEvent.ParticipantConnected, onParticipantConnected);
  room.on(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
  room.on(RoomEvent.TrackSubscribed, onTrackSubscribed);
  room.on(RoomEvent.TrackUnsubscribed, onTrackUnsubscribed);
  room.on(RoomEvent.ActiveSpeakersChanged, onActiveSpeakersChanged);

  return () => {
    if (detached) return;
    detached = true;
    room.off(RoomEvent.ParticipantConnected, onParticipantConnected);
    room.off(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
    room.off(RoomEvent.TrackSubscribed, onTrackSubscribed);
    room.off(RoomEvent.TrackUnsubscribed, onTrackUnsubscribed);
    room.off(RoomEvent.ActiveSpeakersChanged, onActiveSpeakersChanged);
  };
}
