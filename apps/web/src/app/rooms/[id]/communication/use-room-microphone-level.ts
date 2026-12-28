'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { LocalAudioTrack, RoomEvent, Track, type Room } from 'livekit-client';
import { MicrophoneLevelProcessor } from './room-microphone-level-processor';

/** Controls only the outgoing microphone. Screen audio and playback are untouched. */
export function useRoomMicrophoneLevel(room: Room) {
  const [level, setLevel] = useState(1);
  const [available, setAvailable] = useState(false);
  const [error, setError] = useState('');
  const update = useRef<((level: number) => void) | null>(null);

  useEffect(() => {
    let disposed = false;
    let desired = 1;
    let owned: { track: LocalAudioTrack; processor: MicrophoneLevelProcessor } | undefined;
    let queue: Promise<void> = Promise.resolve();
    const microphone = () => {
      const track = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.track;
      return track instanceof LocalAudioTrack ? track : undefined;
    };
    const release = async () => {
      const previous = owned;
      owned = undefined;
      if (previous && previous.track.getProcessor() === previous.processor) await previous.track.stopProcessor();
    };
    const synchronize = async () => {
      if (disposed) { await release(); return; }
      const track = microphone();
      setAvailable(Boolean(track));
      if (owned && (owned.track !== track || owned.track.getProcessor() !== owned.processor)) await release();
      if (!track || desired === 1) { await release(); return; }
      if (owned) { owned.processor.setLevel(desired); return; }
      // Never replace another feature's processor.
      if (track.getProcessor()) throw new Error('Microphone processing is already in use.');
      const processor = new MicrophoneLevelProcessor(desired);
      owned = { track, processor };
      await track.setProcessor(processor);
      if (disposed || microphone() !== track) await release();
      else processor.setLevel(desired);
    };
    const schedule = () => {
      queue = queue.then(synchronize).catch(async () => {
        await release().catch(() => undefined);
        if (!disposed) {
          desired = 1;
          setLevel(1);
          setError('Microphone level could not be applied. Check browser audio support and try again.');
        }
      });
    };
    update.current = (next) => {
      desired = Math.max(0, Math.min(1, next));
      setLevel(desired);
      setError('');
      schedule();
    };
    room.on(RoomEvent.LocalTrackPublished, schedule);
    room.on(RoomEvent.LocalTrackUnpublished, schedule);
    room.on(RoomEvent.Reconnected, schedule);
    schedule();
    return () => {
      disposed = true;
      update.current = null;
      room.off(RoomEvent.LocalTrackPublished, schedule);
      room.off(RoomEvent.LocalTrackUnpublished, schedule);
      room.off(RoomEvent.Reconnected, schedule);
      schedule();
    };
  }, [room]);

  const changeLevel = useCallback((next: number) => {
    if (Number.isFinite(next)) update.current?.(next);
  }, []);
  return { level, available, error, changeLevel };
}
