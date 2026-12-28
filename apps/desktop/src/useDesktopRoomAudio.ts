import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Room,
  RoomEvent,
  Track,
  type RemoteAudioTrack,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
  type Participant,
  type LocalAudioTrack,
} from 'livekit-client';
import { desktopRoomAudioErrorMessage } from './desktop-room-audio-errors';
import { prepareDesktopPttMicrophone, reopenDesktopMicrophone, silenceDesktopMicrophone } from './desktop-ptt-microphone';
import { requestDesktopRoomLiveKitSession } from './desktop-room-livekit-client';

export type DesktopRoomAudioState = 'idle' | 'joining' | 'connected' | 'reconnecting' | 'disconnected' | 'error';

export type DesktopRoomAudioParticipant = {
  identity: string;
  displayName: string;
};

export type DesktopRoomRemoteAudioTrack = {
  key: string;
  participantId: string;
  participantName: string;
  track: RemoteAudioTrack;
};

function participantName(participant: RemoteParticipant): string {
  return participant.name?.trim() || 'Room member';
}

function readParticipants(room: Room): DesktopRoomAudioParticipant[] {
  return Array.from(room.remoteParticipants.values(), (participant) => ({
    identity: participant.identity,
    displayName: participantName(participant),
  }));
}

function readActiveSpeakerIdentities(room: Room): Set<string> {
  return new Set(room.activeSpeakers.map((participant) => participant.identity));
}

export function useDesktopRoomAudio(roomId: string) {
  const [state, setState] = useState<DesktopRoomAudioState>('idle');
  const [activeRoom, setActiveRoom] = useState<Room | null>(null);
  const [muted, setMuted] = useState(true);
  const [participants, setParticipants] = useState<DesktopRoomAudioParticipant[]>([]);
  const [activeSpeakerIdentities, setActiveSpeakerIdentities] = useState<Set<string>>(() => new Set());
  const [remoteTracks, setRemoteTracks] = useState<DesktopRoomRemoteAudioTrack[]>([]);
  const [audioPlaybackBlocked, setAudioPlaybackBlocked] = useState(false);
  const [error, setError] = useState('');
  const stateRef = useRef<DesktopRoomAudioState>('idle');
  const muteIntentRef = useRef(true);
  const muteCommandRef = useRef<Promise<boolean>>(Promise.resolve(true));
  const pttTrackRef = useRef<{ room: Room; track: LocalAudioTrack } | null>(null);
  const roomRef = useRef<Room | null>(null);
  const teardownRef = useRef<(() => void) | null>(null);
  const attemptRef = useRef(0);
  const trackKeyRef = useRef(0);

  const stopRoom = useCallback((room: Room) => {
    if (roomRef.current === room) {
      roomRef.current = null;
      setActiveRoom(null);
      const teardown = teardownRef.current;
      teardownRef.current = null;
      teardown?.();
    }
    room.disconnect();
  }, []);

  const releaseRoom = useCallback(() => {
    const room = roomRef.current;
    if (room) stopRoom(room);
    pttTrackRef.current = null;
    muteIntentRef.current = true;
    setMuted(true);
    setParticipants([]);
    setActiveSpeakerIdentities(new Set());
    setRemoteTracks([]);
    setAudioPlaybackBlocked(false);
  }, [stopRoom]);

  const leave = useCallback(() => {
    attemptRef.current += 1;
    releaseRoom();
    setError('');
    stateRef.current = 'idle';
    setState('idle');
  }, [releaseRoom]);

  const join = useCallback(async (startMuted = false) => {
    const attempt = ++attemptRef.current;
    releaseRoom();
    setError('');
    stateRef.current = 'joining';
    setState('joining');

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone access is unavailable in this app session.');
      stateRef.current = 'error';
      setState('error');
      return;
    }

    let room: Room | null = null;
    try {
      const session = await requestDesktopRoomLiveKitSession(roomId);
      if (attempt !== attemptRef.current) return;

      room = new Room({ adaptiveStream: true, dynacast: true });
      roomRef.current = room;
      setActiveRoom(room);
      const updateRoster = () => {
        if (attempt === attemptRef.current) setParticipants(readParticipants(room!));
      };
      const onParticipantConnected = () => updateRoster();
      const onParticipantDisconnected = (participant: RemoteParticipant) => {
        updateRoster();
        setRemoteTracks((current) => current.filter((entry) => entry.participantId !== participant.identity));
        setActiveSpeakerIdentities((current) => {
          if (!current.has(participant.identity)) return current;
          const next = new Set(current);
          next.delete(participant.identity);
          return next;
        });
      };
      const onActiveSpeakersChanged = (speakers: Participant[]) => {
        if (attempt !== attemptRef.current || stateRef.current !== 'connected') return;
        setActiveSpeakerIdentities(new Set(speakers.map((participant) => participant.identity)));
      };
      const onTrackSubscribed = (track: RemoteTrack, _publication: RemoteTrackPublication, participant: RemoteParticipant) => {
        if (track.kind !== Track.Kind.Audio || attempt !== attemptRef.current) return;
        const audioTrack = track as RemoteAudioTrack;
        const key = `${participant.identity}-${++trackKeyRef.current}`;
        setRemoteTracks((current) => [...current.filter((entry) => entry.track !== audioTrack), {
          key,
          participantId: participant.identity,
          participantName: participantName(participant),
          track: audioTrack,
        }]);
        updateRoster();
      };
      const onTrackUnsubscribed = (track: Track) => {
        setRemoteTracks((current) => current.filter((entry) => entry.track !== track));
      };
      const onReconnecting = () => {
        if (attempt === attemptRef.current) {
          setActiveSpeakerIdentities(new Set());
          stateRef.current = 'reconnecting';
          setState('reconnecting');
        }
      };
      const onReconnected = () => {
        if (attempt === attemptRef.current) {
          stateRef.current = 'connected';
          setState('connected');
          setParticipants(readParticipants(room!));
          setActiveSpeakerIdentities(readActiveSpeakerIdentities(room!));
        }
      };
      const onAudioPlaybackStatusChanged = () => {
        if (attempt === attemptRef.current) setAudioPlaybackBlocked(!room!.canPlaybackAudio);
      };
      const onDisconnected = () => {
        if (attempt !== attemptRef.current || roomRef.current !== room) return;
        stateRef.current = 'disconnected';
        muteIntentRef.current = true;
        setState('disconnected');
        setMuted(true);
        setParticipants([]);
        setActiveSpeakerIdentities(new Set());
        setRemoteTracks([]);
        setAudioPlaybackBlocked(false);
        setError('Voice connection ended. Choose Join voice to reconnect.');
      };

      room.on(RoomEvent.ParticipantConnected, onParticipantConnected);
      room.on(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
      room.on(RoomEvent.ActiveSpeakersChanged, onActiveSpeakersChanged);
      room.on(RoomEvent.TrackSubscribed, onTrackSubscribed);
      room.on(RoomEvent.TrackUnsubscribed, onTrackUnsubscribed);
      room.on(RoomEvent.Reconnecting, onReconnecting);
      room.on(RoomEvent.Reconnected, onReconnected);
      room.on(RoomEvent.AudioPlaybackStatusChanged, onAudioPlaybackStatusChanged);
      room.on(RoomEvent.Disconnected, onDisconnected);
      teardownRef.current = () => {
        room?.off(RoomEvent.ParticipantConnected, onParticipantConnected);
        room?.off(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
        room?.off(RoomEvent.ActiveSpeakersChanged, onActiveSpeakersChanged);
        room?.off(RoomEvent.TrackSubscribed, onTrackSubscribed);
        room?.off(RoomEvent.TrackUnsubscribed, onTrackUnsubscribed);
        room?.off(RoomEvent.Reconnecting, onReconnecting);
        room?.off(RoomEvent.Reconnected, onReconnected);
        room?.off(RoomEvent.AudioPlaybackStatusChanged, onAudioPlaybackStatusChanged);
        room?.off(RoomEvent.Disconnected, onDisconnected);
      };

      await room.connect(session.serverUrl, session.token);
      if (attempt !== attemptRef.current) {
        stopRoom(room);
        return;
      }
      muteIntentRef.current = startMuted;
      await room.localParticipant.setMicrophoneEnabled(!startMuted);
      if (attempt !== attemptRef.current) {
        stopRoom(room);
        return;
      }
      setMuted(startMuted);
      setParticipants(readParticipants(room));
      setActiveSpeakerIdentities(readActiveSpeakerIdentities(room));
      setAudioPlaybackBlocked(!room.canPlaybackAudio);
      stateRef.current = 'connected';
      setState('connected');
    } catch (cause) {
      if (room) stopRoom(room);
      if (attempt !== attemptRef.current) return;
      muteIntentRef.current = true;
      setMuted(true);
      setParticipants([]);
      setActiveSpeakerIdentities(new Set());
      setRemoteTracks([]);
      setError(desktopRoomAudioErrorMessage(cause));
      stateRef.current = 'error';
      setState('error');
    }
  }, [releaseRoom, roomId, stopRoom]);

  const setMicrophoneMuted = useCallback((nextMuted: boolean): Promise<boolean> => {
    muteIntentRef.current = nextMuted;
    const room = roomRef.current;
    if (!room || (stateRef.current !== 'connected' && stateRef.current !== 'reconnecting')) {
      return Promise.resolve(false);
    }
    if (nextMuted) silenceDesktopMicrophone(room);

    const command = muteCommandRef.current.catch(() => false).then(async () => {
      if (roomRef.current !== room) return false;
      while (roomRef.current === room) {
        if (stateRef.current !== 'connected' && stateRef.current !== 'reconnecting') return false;
        const targetMuted = muteIntentRef.current;
        try {
          await room.localParticipant.setMicrophoneEnabled(!targetMuted);
          if (muteIntentRef.current) silenceDesktopMicrophone(room);
          else if (!targetMuted) {
            // An earlier release may have closed the media gate before SDK mute completed.
            reopenDesktopMicrophone(room);
          }
        } catch (cause) {
          if (roomRef.current !== room) return false;
          if (muteIntentRef.current !== targetMuted) continue;
          silenceDesktopMicrophone(room);
          muteIntentRef.current = true;
          setMuted(true);
          setError(desktopRoomAudioErrorMessage(cause));
          return false;
        }
        if (roomRef.current !== room || (stateRef.current !== 'connected' && stateRef.current !== 'reconnecting')) return false;
        if (muteIntentRef.current === targetMuted) {
          setMuted(targetMuted);
          setError('');
          return true;
        }
      }
      return false;
    });
    muteCommandRef.current = command.then((result) => result, () => false);
    return command;
  }, []);

  const toggleMute = useCallback(() => setMicrophoneMuted(!muteIntentRef.current), [setMicrophoneMuted]);

  // Track processors and mute commands must not swap the sender concurrently.
  const runMicrophoneOperation = useCallback((room: Room, operation: () => Promise<void>): Promise<void> => {
    const command = muteCommandRef.current.catch(() => false).then(async () => {
      if (roomRef.current !== room) throw new Error('The voice room has changed.');
      try {
        await operation();
      } finally {
        if (muteIntentRef.current) silenceDesktopMicrophone(room);
      }
    });
    muteCommandRef.current = command.then(() => true, () => false);
    return command;
  }, []);

  const ensureMicrophoneMuted = useCallback(async (): Promise<boolean> => {
    const room = roomRef.current;
    const muted = await setMicrophoneMuted(true);
    // A failed mute must never leave a push-to-talk microphone transmitting.
    if (!muted && room && roomRef.current === room && room.localParticipant.isMicrophoneEnabled) {
      leave();
    }
    return muted;
  }, [leave, setMicrophoneMuted]);

  const preparePushToTalkMicrophone = useCallback((isCurrent: () => boolean): Promise<boolean> => {
    const room = roomRef.current;
    if (!room || stateRef.current !== 'connected') return Promise.resolve(false);
    const command = muteCommandRef.current.catch(() => false).then(async () => {
      const current = () => roomRef.current === room && stateRef.current === 'connected' && isCurrent();
      if (!current()) return false;
      try {
        const track = await prepareDesktopPttMicrophone(room, current);
        if (track) pttTrackRef.current = { room, track };
        return current();
      } catch (cause) {
        if (current()) setError(desktopRoomAudioErrorMessage(cause));
        return false;
      }
    });
    muteCommandRef.current = command;
    return command;
  }, []);

  const releasePushToTalkMicrophone = useCallback(() => {
    const command = muteCommandRef.current.catch(() => false).then(async () => {
      const owned = pttTrackRef.current;
      pttTrackRef.current = null;
      if (!owned || roomRef.current !== owned.room || !muteIntentRef.current) return true;
      try { await owned.room.localParticipant.unpublishTrack(owned.track, true); }
      catch { owned.track.stop(); }
      return true;
    });
    muteCommandRef.current = command;
    return command;
  }, []);

  const startAudio = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    try {
      await room.startAudio();
      if (roomRef.current === room) {
        setAudioPlaybackBlocked(!room.canPlaybackAudio);
        setError('');
      }
    } catch {
      if (roomRef.current === room) {
        setAudioPlaybackBlocked(true);
        setError('Room audio could not start. Check the app sound settings and try again.');
      }
    }
  }, []);

  useEffect(() => () => {
    attemptRef.current += 1;
    const room = roomRef.current;
    if (room) stopRoom(room);
  }, [stopRoom]);

  return {
    state,
    room: activeRoom,
    muted,
    participants,
    activeSpeakerIdentities,
    remoteTracks,
    audioPlaybackBlocked,
    error,
    join,
    leave,
    toggleMute,
    runMicrophoneOperation,
    setMicrophoneMuted,
    ensureMicrophoneMuted,
    preparePushToTalkMicrophone,
    releasePushToTalkMicrophone,
    startAudio,
  };
}
