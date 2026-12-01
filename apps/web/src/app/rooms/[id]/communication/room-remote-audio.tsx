'use client';

import { useEffect, useRef } from 'react';
import type { RemoteAudioTrack } from 'livekit-client';
import styles from './room-communication.module.css';

export function RoomRemoteAudio({ track, participantName }: { track: RemoteAudioTrack; participantName: string }) {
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

  return <audio ref={audioRef} autoPlay className={styles.remoteAudio} aria-label={`Audio from ${participantName}`} />;
}
