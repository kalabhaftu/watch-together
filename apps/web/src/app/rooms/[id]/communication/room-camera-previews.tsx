'use client';

import type { LocalVideoTrack } from 'livekit-client';
import styles from './room-camera-controls.module.css';
import { RoomVideoTrack } from './room-video-track';
import type { RoomRemoteCameraTrack } from './use-room-remote-camera-tracks';

export function RoomCameraPreviews({
  cameraEnabled,
  localTrack,
  remoteTracks,
}: {
  cameraEnabled: boolean;
  localTrack: LocalVideoTrack | null;
  remoteTracks: RoomRemoteCameraTrack[];
}) {
  const showLocalPreview = cameraEnabled && localTrack;

  if (!showLocalPreview && remoteTracks.length === 0) {
    return <p className={styles.note} role="status">Your camera is off. Other room cameras appear here when members enable them.</p>;
  }

  return (
    <div className={styles.tiles} aria-label={showLocalPreview ? 'Camera previews' : 'Room member cameras'}>
      {showLocalPreview ? (
        <figure className={styles.tile}>
          <RoomVideoTrack track={localTrack} label="Your camera preview" muted />
          <figcaption className={styles.caption}>You</figcaption>
        </figure>
      ) : null}
      {remoteTracks.map((entry) => (
        <figure className={styles.tile} key={entry.key}>
          <RoomVideoTrack track={entry.track} label={`Camera from ${entry.participantName}`} muted={false} />
          <figcaption className={styles.caption}>{entry.participantName}</figcaption>
        </figure>
      ))}
    </div>
  );
}
