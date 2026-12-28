import { useCallback, useEffect, useRef, useState } from 'react';
import type { UnlistenFn } from '@tauri-apps/api/event';
import { Track } from 'livekit-client';
import {
  listenDesktopGlobalPtt, startDesktopGlobalPtt, stopDesktopGlobalPtt,
} from './desktop-global-ptt-client';
import type { useDesktopRoomAudio } from './useDesktopRoomAudio';

type Voice = ReturnType<typeof useDesktopRoomAudio>;

function shortcutError(cause: unknown): string {
  if (typeof cause === 'string' && cause.length <= 200) return cause;
  if (cause instanceof Error && cause.message.length <= 200) return cause.message;
  return 'The global shortcut could not be registered. It may be in use by another application.';
}

export function useDesktopPushToTalk({ state, room, setMicrophoneMuted, ensureMicrophoneMuted,
  preparePushToTalkMicrophone, releasePushToTalkMicrophone }: Pick<
  Voice, 'state' | 'room' | 'setMicrophoneMuted' | 'ensureMicrophoneMuted' |
  'preparePushToTalkMicrophone' | 'releasePushToTalkMicrophone'
>) {
  const [enabled, setEnabled] = useState(false);
  const [ready, setReady] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [error, setError] = useState('');
  const enabledRef = useRef(false);
  const hadConnectionRef = useRef(false);
  const supported = typeof navigator !== 'undefined' && navigator.platform === 'Win32';

  const changeEnabled = useCallback((next: boolean) => {
    enabledRef.current = next;
    // Mute immediately, including while registration is still pending.
    void ensureMicrophoneMuted();
    setPressed(false);
    setReady(false);
    setError('');
    setEnabled(next);
  }, [ensureMicrophoneMuted]);

  useEffect(() => {
    if (!enabled) { hadConnectionRef.current = false; return; }
    if (state !== 'connected' || !room) {
      if (hadConnectionRef.current) {
        hadConnectionRef.current = false;
        enabledRef.current = false;
        setEnabled(false);
        setReady(false);
        setPressed(false);
        void ensureMicrophoneMuted();
      }
      return;
    }
    hadConnectionRef.current = true;

    let active = true;
    let armed = false;
    let registrationRequested = false;
    let unlisten: UnlistenFn | undefined;
    let microphone: MediaStreamTrack | undefined;
    let eventRevision = 0;
    const sessionId = crypto.randomUUID();

    const fail = (message: string) => {
      if (!active) return;
      enabledRef.current = false;
      setEnabled(false);
      setReady(false);
      setPressed(false);
      setError(message);
      void ensureMicrophoneMuted();
    };

    const onPressed = (down: boolean) => {
      if (!active || !armed || !enabledRef.current) return;
      const revision = ++eventRevision;
      setPressed(down);
      const operation = down ? setMicrophoneMuted(false) : ensureMicrophoneMuted();
      void operation.then((success) => {
        if (!success && active && revision === eventRevision) {
          fail('Push-to-talk stopped because microphone access could not be confirmed.');
        }
      }).catch(() => fail('Push-to-talk stopped because the microphone could not be controlled.'));
    };

    const start = async () => {
      try {
        if (!await ensureMicrophoneMuted() || !active || !enabledRef.current) {
          if (active && enabledRef.current) fail('Push-to-talk requires a muted microphone before starting.');
          return;
        }
        const prepared = await preparePushToTalkMicrophone(() => active && enabledRef.current);
        if (!active || !enabledRef.current) return;
        if (!prepared) { fail('Push-to-talk could not prepare the microphone. Check microphone permission.'); return; }
        microphone = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.audioTrack?.mediaStreamTrack;
        if (!microphone || microphone.readyState !== 'live') {
          fail('Push-to-talk stopped because the microphone is unavailable.');
          return;
        }
        const onEnded = () => fail('Push-to-talk stopped because microphone access ended.');
        microphone.addEventListener('ended', onEnded);
        removeEndedListener = () => microphone?.removeEventListener('ended', onEnded);
        const detach = await listenDesktopGlobalPtt(sessionId, onPressed);
        if (!active || !enabledRef.current) { detach(); return; }
        unlisten = detach;
        registrationRequested = true;
        await startDesktopGlobalPtt(sessionId);
        if (!active || !enabledRef.current) return;
        armed = true;
        setReady(true);
      } catch (cause) {
        fail(shortcutError(cause));
      }
    };
    let removeEndedListener: (() => void) | undefined;
    void start();

    return () => {
      active = false;
      armed = false;
      unlisten?.();
      removeEndedListener?.();
      void ensureMicrophoneMuted();
      void releasePushToTalkMicrophone();
      if (registrationRequested) void stopDesktopGlobalPtt().catch(() => undefined);
    };
  }, [enabled, state, room, setMicrophoneMuted, ensureMicrophoneMuted,
    preparePushToTalkMicrophone, releasePushToTalkMicrophone]);

  return { supported, enabled, ready, pressed, error, changeEnabled };
}
