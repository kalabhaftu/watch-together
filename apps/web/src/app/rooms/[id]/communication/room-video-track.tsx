'use client';

import { useEffect, useRef } from 'react';
import type { LocalVideoTrack, RemoteVideoTrack } from 'livekit-client';
import styles from './room-camera-controls.module.css';

export function RoomVideoTrack({
  track,
  label,
  muted,
}: {
  track: LocalVideoTrack | RemoteVideoTrack;
  label: string;
  muted: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    track.attach(element);
    return () => {
      track.detach(element);
      element.srcObject = null;
    };
  }, [track]);

  return (
    <video
      ref={videoRef}
      className={styles.video}
      autoPlay
      playsInline
      muted={muted}
      aria-label={label}
    />
  );
}
