import { useCallback, useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track } from 'livekit-client';
import { requestRoomLiveKitSession } from './room-livekit-client';
import { roomAudioErrorMessage } from './room-audio-errors';
import { useAutoDismiss } from '../use-auto-dismiss';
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
  const [microphoneError, setMicrophoneError] = useState('');
  const stateRef = useRef<RoomAudioState>('idle');
  const microphoneMuteIntentRef = useRef(true);
  const microphoneCommandRef = useRef<Promise<boolean>>(Promise.resolve(true));
  const roomRef = useRef<Room | null>(null);
  const connectingRoomsRef = useRef(new Set<Room>());
  const disconnectAfterReconnectRef = useRef(new Set<Room>());
  const teardownRef = useRef<(() => void) | null>(null);
  const attemptRef = useRef(0);
  const trackKeyRef = useRef(0);
  useAutoDismiss(error, () => setError(''), 10_000);
  useAutoDismiss(microphoneError, () => setMicrophoneError(''), 10_000);

  const stopRoom = useCallback((room: Room) => {
    if (roomRef.current === room) {
      roomRef.current = null;
      if (!connectingRoomsRef.current.has(room) && stateRef.current === 'reconnecting') {
        // LiveKit logs a leave request if disconnect() races its own signal
        // reconnect. Keep the room listeners until it reconnects or disconnects.
        disconnectAfterReconnectRef.current.add(room);
        teardownRef.current = null;
        return;
      }
      const teardown = teardownRef.current;
      teardownRef.current = null;
      teardown?.();
    }
    // Disconnecting during Room.connect() makes LiveKit log a leave request
    // while signal reconnection is still pending. Let that attempt settle,
    // then the stale-attempt check below disconnects it cleanly.
    if (!connectingRoomsRef.current.has(room)) room.disconnect();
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
    setMicrophoneError('');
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
      setMicrophoneError('');
      stateRef.current = 'joining';
      setState('joining');

      let requestMicrophone = withMicrophone;
      if (withMicrophone && !navigator.mediaDevices?.getUserMedia) {
        setMicrophoneError(
          roomAudioErrorMessage(Object.assign(new Error('media unavailable'), { name: 'MediaUnavailableError' })),
        );
        requestMicrophone = false;
      }

      let room: Room | null = null;
      try {
        const session = await requestRoomLiveKitSession(roomId);
        if (attempt !== attemptRef.current) return;

        const activeRoom = new Room({ adaptiveStream: true, dynacast: true });
        room = activeRoom;
        roomRef.current = activeRoom;

        const teardownParticipantEvents = bindRoomAudioParticipantEvents(activeRoom, {
          isAttemptCurrent: () => attempt === attemptRef.current,
          isVoiceConnected: () => stateRef.current === 'connected',
          nextTrackKey: () => ++trackKeyRef.current,
          setParticipants,
          setRemoteTracks,
          setActiveSpeakerIdentities,
        });
        let cleanupListeners = () => {};
        const onReconnecting = () => {
          if (attempt === attemptRef.current) {
            stateRef.current = 'reconnecting';
            setState('reconnecting');
            setActiveSpeakerIdentities(new Set());
          }
        };
        const onReconnected = () => {
          if (disconnectAfterReconnectRef.current.delete(activeRoom)) {
            cleanupListeners();
            activeRoom.disconnect();
            return;
          }
          if (attempt === attemptRef.current) {
            stateRef.current = 'connected';
            setState('connected');
            setParticipants(readRoomAudioParticipants(activeRoom));
          }
        };
        const onAudioPlaybackStatusChanged = () => {
          if (attempt === attemptRef.current) setAudioPlaybackBlocked(!activeRoom.canPlaybackAudio);
        };
        const onDisconnected = () => {
          if (disconnectAfterReconnectRef.current.delete(activeRoom)) {
            cleanupListeners();
            return;
          }
          if (attempt !== attemptRef.current || roomRef.current !== activeRoom) return;
          // Invalidate a pending connect or microphone-permission request so it
          // cannot report a stale connection after LiveKit has disconnected.
          attemptRef.current += 1;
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
          setMicrophoneError('');
          setError('Call disconnected. Join again to reconnect.');
        };

        activeRoom.on(RoomEvent.Reconnecting, onReconnecting);
        activeRoom.on(RoomEvent.Reconnected, onReconnected);
        activeRoom.on(RoomEvent.AudioPlaybackStatusChanged, onAudioPlaybackStatusChanged);
        activeRoom.on(RoomEvent.Disconnected, onDisconnected);
        let tornDown = false;
        cleanupListeners = () => {
          if (tornDown) return;
          tornDown = true;
          teardownParticipantEvents();
          activeRoom.off(RoomEvent.Reconnecting, onReconnecting);
          activeRoom.off(RoomEvent.Reconnected, onReconnected);
          activeRoom.off(RoomEvent.AudioPlaybackStatusChanged, onAudioPlaybackStatusChanged);
          activeRoom.off(RoomEvent.Disconnected, onDisconnected);
        };
        teardownRef.current = cleanupListeners;

        const connectPromise = activeRoom.connect(session.serverUrl, session.token);
        connectingRoomsRef.current.add(activeRoom);
        try {
          await connectPromise;
        } finally {
          connectingRoomsRef.current.delete(activeRoom);
        }
        if (attempt !== attemptRef.current) {
          stopRoom(activeRoom);
          return;
        }
        microphoneMuteIntentRef.current = true;
        setMuted(true);
        setParticipants(readRoomAudioParticipants(activeRoom));
        setActiveSpeakerIdentities(readActiveSpeakerIdentities(activeRoom));
        setAudioPlaybackBlocked(!activeRoom.canPlaybackAudio);
        stateRef.current = 'connected';
        setState('connected');

        microphoneMuteIntentRef.current = !requestMicrophone;
        if (requestMicrophone) {
          try {
            await activeRoom.localParticipant.setMicrophoneEnabled(true);
          } catch (cause) {
            if (attempt !== attemptRef.current) {
              stopRoom(activeRoom);
              return;
            }
            // Keep the call connected muted so the member can still listen and retry microphone access.
            microphoneMuteIntentRef.current = true;
            setMicrophoneError(roomAudioErrorMessage(cause));
          }
        }
        if (attempt !== attemptRef.current) {
          stopRoom(activeRoom);
          return;
        }
        setMuted(!activeRoom.localParticipant.isMicrophoneEnabled);
        setParticipants(readRoomAudioParticipants(activeRoom));
        setActiveSpeakerIdentities(readActiveSpeakerIdentities(activeRoom));
        setAudioPlaybackBlocked(!activeRoom.canPlaybackAudio);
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
        setMicrophoneError('');
        setError(roomAudioErrorMessage(cause));
        stateRef.current = 'error';
        setState('error');
      }
    },
    [releaseRoom, roomId, stopRoom],
  );

  const setMicrophoneMuted = useCallback((nextMuted: boolean): Promise<boolean> => {
    microphoneMuteIntentRef.current = nextMuted;
    if (!nextMuted) setMicrophoneError('');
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
            if (!targetMuted) {
              const stale = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.audioTrack;
              if (stale?.mediaStreamTrack.readyState === 'ended') {
                await room.localParticipant.unpublishTrack(stale);
                if (roomRef.current !== room) return false;
                if (microphoneMuteIntentRef.current) continue;
              }
            }
            await room.localParticipant.setMicrophoneEnabled(!targetMuted);
          } catch (cause) {
            if (roomRef.current !== room) return false;
            if (microphoneMuteIntentRef.current !== targetMuted) continue;
            const actualMuted = !room.localParticipant.isMicrophoneEnabled;
            microphoneMuteIntentRef.current = actualMuted;
            setMuted(actualMuted);
            setMicrophoneError(roomAudioErrorMessage(cause));
            return false;
          }
          if (roomRef.current !== room || (stateRef.current !== 'connected' && stateRef.current !== 'reconnecting'))
            return false;
          if (microphoneMuteIntentRef.current === targetMuted) {
            setMuted(targetMuted);
            setMicrophoneError('');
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
    microphoneError,
    room: roomRef.current,
    join,
    leave,
    toggleMute,
    setMicrophoneMuted,
    startAudio,
  };
}
