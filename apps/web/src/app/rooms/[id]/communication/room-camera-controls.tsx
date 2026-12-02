'use client';

import type { Room } from 'livekit-client';
import styles from './room-camera-controls.module.css';
import { useRoomCamera } from './use-room-camera';
import { useRoomCameraQuality } from './use-room-camera-quality';
import { RoomCameraQualityControls } from './room-camera-quality-controls';
import { RoomVideoTrack } from './room-video-track';

export function RoomCameraControls({ room }: { room: Room }) {
  const camera = useRoomCamera(room);
  const quality = useRoomCameraQuality(camera.localCameraTrack, camera.turnCameraOff);

  return (
    <section className={styles.section} aria-label="Room camera">
      <div className={styles.heading}>
        <div>
          <h4 className={styles.title}>Camera</h4>
          <p className={styles.description}>
            Your camera stays off until you turn it on. When enabled, your preview and video are shared with room members.
          </p>
        </div>
        <button
          className="button-secondary"
          type="button"
          onClick={() => void camera.toggleCamera(quality.captureOptions)}
          disabled={camera.switchingCamera || quality.applying}
          aria-pressed={camera.cameraEnabled}
          aria-busy={camera.switchingCamera || quality.applying}
        >
          {camera.switchingCamera
            ? 'Starting camera…'
            : camera.cameraEnabled
              ? 'Turn camera off'
              : 'Turn camera on'}
        </button>
      </div>

      <RoomCameraQualityControls
        mode={quality.mode}
        profile={quality.profile}
        applying={quality.applying}
        error={quality.error}
        disabled={camera.switchingCamera || quality.applying}
        onModeChange={quality.changeMode}
      />

      {camera.error ? <p className={styles.error} role="alert">{camera.error}</p> : null}

      {camera.cameraEnabled && camera.localCameraTrack ? (
        <div className={styles.tiles} aria-label="Camera previews">
          <figure className={styles.tile}>
            <RoomVideoTrack track={camera.localCameraTrack} label="Your camera preview" muted />
            <figcaption className={styles.caption}>You</figcaption>
          </figure>
          {camera.remoteCameraTracks.map((entry) => (
            <figure className={styles.tile} key={entry.key}>
              <RoomVideoTrack track={entry.track} label={`Camera from ${entry.participantName}`} muted={false} />
              <figcaption className={styles.caption}>{entry.participantName}</figcaption>
            </figure>
          ))}
        </div>
      ) : camera.remoteCameraTracks.length > 0 ? (
        <div className={styles.tiles} aria-label="Room member cameras">
          {camera.remoteCameraTracks.map((entry) => (
            <figure className={styles.tile} key={entry.key}>
              <RoomVideoTrack track={entry.track} label={`Camera from ${entry.participantName}`} muted={false} />
              <figcaption className={styles.caption}>{entry.participantName}</figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <p className={styles.note} role="status">Your camera is off. Other room cameras appear here when members enable them.</p>
      )}
    </section>
  );
}
