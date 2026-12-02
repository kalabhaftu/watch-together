'use client';

import { useEffect, useRef } from 'react';
import type { RemoteAudioTrack } from 'livekit-client';
import styles from './room-communication.module.css';

export function RoomRemoteAudio({
  track,
  participantName,
  volume,
}: {
  track: RemoteAudioTrack;
  participantName: string;
  volume: number;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const element = audioRef.current;
    if (!element) return;
    track.attach(element);
    return () => {
      track.detach(element);
      element.srcObject = null;
    };
  }, [track]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = Math.min(1, Math.max(0, volume));
  }, [volume]);

  return <audio ref={audioRef} autoPlay className={styles.remoteAudio} aria-label={`Audio from ${participantName}`} />;
}
