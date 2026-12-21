import { useCallback, useEffect, useRef, useState } from 'react';
import { Room, RoomEvent } from 'livekit-client';
import { requestRoomLiveKitSession } from './room-livekit-client';
import { roomAudioErrorMessage } from './room-audio-errors';
import {
  bindRoomAudioParticipantEvents,
  readActiveSpeakerIdentities,
  readRoomAudioParticipants,
  type RoomAudioParticipant,
  type RoomRemoteAudioTrack,
} from './room-audio-participant-events';

export type { RoomAudioParticipant, RoomRemoteAudioTrack } from './room-audio-participant-events';

export type RoomAudioState = 'idle' | 'joining' | 'connected' | 'reconnecting' | 'disconnected' | 'error';

export function useRoomAudio(roomId: string) {
  const [state, setState] = useState<RoomAudioState>('idle');
  const [muted, setMuted] = useState(true);
  const [participants, setParticipants] = useState<RoomAudioParticipant[]>([]);
  const [remoteTracks, setRemoteTracks] = useState<RoomRemoteAudioTrack[]>([]);
  const [activeSpeakerIdentities, setActiveSpeakerIdentities] = useState<Set<string>>(() => new Set());
  const [audioPlaybackBlocked, setAudioPlaybackBlocked] = useState(false);
  const [error, setError] = useState('');
  const stateRef = useRef<RoomAudioState>('idle');
  const microphoneMuteIntentRef = useRef(true);
  const microphoneCommandRef = useRef<Promise<boolean>>(Promise.resolve(true));
  const roomRef = useRef<Room | null>(null);
  const teardownRef = useRef<(() => void) | null>(null);
  const attemptRef = useRef(0);
  const trackKeyRef = useRef(0);

  const stopRoom = useCallback((room: Room) => {
    if (roomRef.current === room) {
      roomRef.current = null;
      const teardown = teardownRef.current;
      teardownRef.current = null;
      teardown?.();
    }
    room.disconnect();
  }, []);

  const teardownRoom = useCallback(() => {
    const room = roomRef.current;
    if (room) stopRoom(room);
  }, [stopRoom]);

  const releaseRoom = useCallback(() => {
    teardownRoom();
    microphoneMuteIntentRef.current = true;
    setMuted(true);
    setParticipants([]);
    setRemoteTracks([]);
    setActiveSpeakerIdentities(new Set());
    setAudioPlaybackBlocked(false);
  }, [teardownRoom]);

  const leave = useCallback(() => {
    attemptRef.current += 1;
    releaseRoom();
    setError('');
    stateRef.current = 'idle';
    setState('idle');
  }, [releaseRoom]);

  const previousRoomIdRef = useRef(roomId);
  useEffect(() => {
    if (previousRoomIdRef.current === roomId) return;
    previousRoomIdRef.current = roomId;
    leave();
  }, [leave, roomId]);

  const join = useCallback(
    async ({ withMicrophone }: { withMicrophone: boolean }) => {
      const attempt = ++attemptRef.current;
      releaseRoom();
      setError('');
      stateRef.current = 'joining';
      setState('joining');

      if (withMicrophone && !navigator.mediaDevices?.getUserMedia) {
        setError(
          roomAudioErrorMessage(Object.assign(new Error('media unavailable'), { name: 'MediaUnavailableError' })),
        );
        stateRef.current = 'error';
        setState('error');
        return;
      }

      let room: Room | null = null;
      try {
        const session = await requestRoomLiveKitSession(roomId);
        if (attempt !== attemptRef.current) return;

        room = new Room({ adaptiveStream: true, dynacast: true });
        roomRef.current = room;

        const teardownParticipantEvents = bindRoomAudioParticipantEvents(room, {
          isAttemptCurrent: () => attempt === attemptRef.current,
          isVoiceConnected: () => stateRef.current === 'connected',
          nextTrackKey: () => ++trackKeyRef.current,
          setParticipants,
          setRemoteTracks,
          setActiveSpeakerIdentities,
        });
        const onReconnecting = () => {
          if (attempt === attemptRef.current) {
            stateRef.current = 'reconnecting';
            setState('reconnecting');
            setActiveSpeakerIdentities(new Set());
          }
        };
        const onReconnected = () => {
          if (attempt === attemptRef.current) {
            stateRef.current = 'connected';
            setState('connected');
            setParticipants(readRoomAudioParticipants(room!));
          }
        };
        const onAudioPlaybackStatusChanged = () => {
          if (attempt === attemptRef.current) setAudioPlaybackBlocked(!room!.canPlaybackAudio);
        };
        const onDisconnected = () => {
          if (attempt !== attemptRef.current || roomRef.current !== room) return;
          const teardown = teardownRef.current;
          teardownRef.current = null;
          teardown?.();
          roomRef.current = null;
          stateRef.current = 'disconnected';
          microphoneMuteIntentRef.current = true;
          setState('disconnected');
          setMuted(true);
          setParticipants([]);
          setRemoteTracks([]);
          setActiveSpeakerIdentities(new Set());
          setAudioPlaybackBlocked(false);
          setError('Call disconnected. Join again to reconnect.');
        };

        room.on(RoomEvent.Reconnecting, onReconnecting);
        room.on(RoomEvent.Reconnected, onReconnected);
        room.on(RoomEvent.AudioPlaybackStatusChanged, onAudioPlaybackStatusChanged);
        room.on(RoomEvent.Disconnected, onDisconnected);
        let tornDown = false;
        teardownRef.current = () => {
          if (tornDown) return;
          tornDown = true;
          teardownParticipantEvents();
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
        microphoneMuteIntentRef.current = !withMicrophone;
        if (withMicrophone) await room.localParticipant.setMicrophoneEnabled(true);
        if (attempt !== attemptRef.current) {
          stopRoom(room);
          return;
        }
        setMuted(!withMicrophone);
        setParticipants(readRoomAudioParticipants(room));
        setActiveSpeakerIdentities(readActiveSpeakerIdentities(room));
        setAudioPlaybackBlocked(!room.canPlaybackAudio);
        stateRef.current = 'connected';
        setState('connected');
      } catch (cause) {
        if (room) stopRoom(room);
        if (attempt !== attemptRef.current) return;
        microphoneMuteIntentRef.current = true;
        setMuted(true);
        setParticipants([]);
        setRemoteTracks([]);
        setActiveSpeakerIdentities(new Set());
        setError(roomAudioErrorMessage(cause));
        stateRef.current = 'error';
        setState('error');
      }
    },
    [releaseRoom, roomId, stopRoom],
  );

  const setMicrophoneMuted = useCallback((nextMuted: boolean): Promise<boolean> => {
    microphoneMuteIntentRef.current = nextMuted;
    const room = roomRef.current;
    if (!room || (stateRef.current !== 'connected' && stateRef.current !== 'reconnecting')) {
      return Promise.resolve(false);
    }

    const command = microphoneCommandRef.current
      .catch(() => false)
      .then(async () => {
        if (roomRef.current !== room) return false;
        while (roomRef.current === room) {
          if (stateRef.current !== 'connected' && stateRef.current !== 'reconnecting') return false;
          const targetMuted = microphoneMuteIntentRef.current;
          try {
            await room.localParticipant.setMicrophoneEnabled(!targetMuted);
          } catch (cause) {
            if (roomRef.current !== room) return false;
            if (microphoneMuteIntentRef.current !== targetMuted) continue;
            const actualMuted = !room.localParticipant.isMicrophoneEnabled;
            microphoneMuteIntentRef.current = actualMuted;
            setMuted(actualMuted);
            setError(roomAudioErrorMessage(cause));
            return false;
          }
          if (roomRef.current !== room || (stateRef.current !== 'connected' && stateRef.current !== 'reconnecting'))
            return false;
          if (microphoneMuteIntentRef.current === targetMuted) {
            setMuted(targetMuted);
            setError('');
            return true;
          }
        }
        return false;
      });
    microphoneCommandRef.current = command.then(
      (result) => result,
      () => false,
    );
    return command;
  }, []);

  const toggleMute = useCallback(() => setMicrophoneMuted(!microphoneMuteIntentRef.current), [setMicrophoneMuted]);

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
        setError('Remote voice audio could not start. Check your browser sound settings and try again.');
      }
    }
  }, []);

  useEffect(
    () => () => {
      attemptRef.current += 1;
      teardownRoom();
    },
    [teardownRoom],
  );

  return {
    state,
    muted,
    participants,
    remoteTracks,
    activeSpeakerIdentities,
    audioPlaybackBlocked,
    error,
    room: roomRef.current,
    join,
    leave,
    toggleMute,
    setMicrophoneMuted,
    startAudio,
  };
}
