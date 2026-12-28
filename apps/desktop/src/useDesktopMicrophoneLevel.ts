import { useCallback, useEffect, useRef, useState } from 'react';
import { LocalAudioTrack, RoomEvent, Track, type Room } from 'livekit-client';
import { DesktopMicrophoneLevelProcessor } from './desktop-microphone-level-processor';

export type DesktopMicrophoneOperationRunner = (room: Room, operation: () => Promise<void>) => Promise<void>;

export function useDesktopMicrophoneLevel(
  room: Room | null, runMicrophoneOperation: DesktopMicrophoneOperationRunner, enabled: boolean,
) {
  const [level, setLevel] = useState(1);
  const [available, setAvailable] = useState(false);
  const [error, setError] = useState('');
  const levelRef = useRef(1);
  const enabledRef = useRef(enabled);
  const scheduleRef = useRef<(() => void) | null>(null);
  enabledRef.current = enabled;

  useEffect(() => {
    levelRef.current = 1;
    setLevel(1);
    setError('');
    setAvailable(false);
    if (!room) return;

    let disposed = false;
    let owned: { track: LocalAudioTrack; processor: DesktopMicrophoneLevelProcessor } | undefined;
    let queue: Promise<void> = Promise.resolve();

    const microphone = () => {
      const track = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.audioTrack;
      return track instanceof LocalAudioTrack ? track : undefined;
    };

    // A live sender keeps its processor at unity until LiveKit stops the track.
    // Stopping a processor can reopen the SDK's raw track during a concurrent mute.
    const relinquish = () => {
      owned?.processor.setLevel(1);
      owned = undefined;
    };

    const synchronize = async () => {
      if (disposed || !enabledRef.current) {
        if (!disposed) setAvailable(false);
        relinquish();
        return;
      }
      const track = microphone();
      setAvailable(Boolean(track));
      if (owned && (owned.track !== track || owned.track.getProcessor() !== owned.processor)) relinquish();
      if (!track) return;
      const existing = track.getProcessor();
      if (existing instanceof DesktopMicrophoneLevelProcessor) {
        owned = { track, processor: existing };
        existing.setLevel(levelRef.current);
        return;
      }
      if (levelRef.current === 1) return;
      if (existing) throw new Error('Microphone processing is already in use.');
      const processor = new DesktopMicrophoneLevelProcessor(levelRef.current);
      owned = { track, processor };
      await track.setProcessor(processor);
      if (disposed || !enabledRef.current || microphone() !== track) relinquish();
      else processor.setLevel(levelRef.current);
    };

    const schedule = () => {
      queue = queue.then(() => runMicrophoneOperation(room, synchronize)).catch(async () => {
        const previous = owned;
        relinquish();
        if (previous && previous.track.getProcessor() !== previous.processor) {
          await previous.processor.destroy().catch(() => undefined);
        }
        if (!disposed) {
          levelRef.current = 1;
          setLevel(1);
          setError('Microphone level could not be applied. Check audio support and try again.');
        }
      });
    };

    scheduleRef.current = schedule;
    room.on(RoomEvent.LocalTrackPublished, schedule);
    room.on(RoomEvent.LocalTrackUnpublished, schedule);
    room.on(RoomEvent.Reconnected, schedule);
    schedule();
    return () => {
      disposed = true;
      if (scheduleRef.current === schedule) scheduleRef.current = null;
      room.off(RoomEvent.LocalTrackPublished, schedule);
      room.off(RoomEvent.LocalTrackUnpublished, schedule);
      room.off(RoomEvent.Reconnected, schedule);
      schedule();
    };
  }, [room, runMicrophoneOperation]);

  useEffect(() => { scheduleRef.current?.(); }, [enabled]);

  const changeLevel = useCallback((next: number) => {
    if (!Number.isFinite(next) || !enabledRef.current || !scheduleRef.current) return;
    const value = Math.max(0, Math.min(1, next));
    levelRef.current = value;
    setLevel(value);
    setError('');
    scheduleRef.current();
  }, []);

  return { level, available: enabled && available, error, changeLevel };
}
