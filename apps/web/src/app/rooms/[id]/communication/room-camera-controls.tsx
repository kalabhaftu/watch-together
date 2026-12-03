'use client';

import type { Room } from 'livekit-client';
import { useRef } from 'react';
import type { DataSaverMode } from '../../../auth-client';
import styles from './room-camera-controls.module.css';
import { RoomCameraDeviceControls } from './room-camera-device-controls';
import { RoomCameraPreviews } from './room-camera-previews';
import { useRoomCamera } from './use-room-camera';
import { useRoomCameraDevices } from './use-room-camera-devices';
import { useRoomCameraOperations } from './use-room-camera-operations';
import { useRoomCameraQuality } from './use-room-camera-quality';
import { RoomCameraQualityControls } from './room-camera-quality-controls';
import { useRoomRemoteCameraTracks } from './use-room-remote-camera-tracks';
import { RoomCameraAutoDisableControls } from './room-camera-auto-disable-controls';

export function RoomCameraControls({
  room,
  accountQualityMode,
  accountQualityReady,
}: {
  room: Room;
  accountQualityMode: DataSaverMode;
  accountQualityReady: boolean;
}) {
  const operations = useRoomCameraOperations();
  const camera = useRoomCamera(room, operations.run);
  const devices = useRoomCameraDevices(
    room,
    camera.localCameraTrack,
    camera.cameraEnabled,
    camera.turnCameraOff,
    operations.run,
  );
  const remoteCameraTracks = useRoomRemoteCameraTracks(room);
  const quality = useRoomCameraQuality(
    camera.localCameraTrack,
    camera.turnCameraOff,
    devices.activeDeviceId,
    accountQualityMode,
    room,
    operations.run,
  );
  const controlsDisabled = operations.busy || camera.switchingCamera || devices.switching || quality.applying;
  const cameraToggleDisabled = controlsDisabled || (!camera.cameraEnabled && !accountQualityReady);
  const qualityDisabled = controlsDisabled || !accountQualityReady;
  const cameraTogglePendingRef = useRef(false);

  const toggleCamera = async () => {
    if (cameraTogglePendingRef.current) return;
    cameraTogglePendingRef.current = true;

    try {
      if (camera.cameraEnabled) {
        await camera.toggleCamera();
        return;
      }

      const profileKey = quality.profile.key;
      quality.prepareCapture(profileKey);
      const started = await camera.toggleCamera(quality.captureOptions);
      if (!started) quality.cancelCapture(profileKey);
    } finally {
      cameraTogglePendingRef.current = false;
    }
  };

  return (
    <section className={styles.section} aria-label="Room camera">
      <div className={styles.heading}>
        <div>
          <h4 className={styles.title}>Camera</h4>
          <p className={styles.description}>
            Your camera stays off until you turn it on. When enabled, your preview and video are shared with room members.
          </p>
          {!accountQualityReady ? <p className={styles.description} role="status">Loading your account media quality default…</p> : null}
        </div>
        <button
          className="button-secondary"
          type="button"
          onClick={() => void toggleCamera()}
          disabled={cameraToggleDisabled}
          aria-pressed={camera.cameraEnabled}
          aria-busy={cameraToggleDisabled}
        >
          {!accountQualityReady && !camera.cameraEnabled
            ? 'Loading quality default…'
            : camera.switchingCamera
            ? (camera.cameraEnabled ? 'Turning camera off…' : 'Starting camera…')
            : operations.busy
              ? 'Updating camera…'
            : camera.cameraEnabled
              ? 'Turn camera off'
              : 'Turn camera on'}
        </button>
      </div>

      <RoomCameraQualityControls
        mode={quality.mode}
        profile={quality.profile}
        usingAccountDefault={quality.usingAccountDefault}
        applying={quality.applying}
        error={quality.error}
        disabled={qualityDisabled}
        onModeChange={quality.changeMode}
      />

      <RoomCameraAutoDisableControls
        cameraEnabled={camera.cameraEnabled}
        estimate={quality.estimate}
        suspended={controlsDisabled}
        turnCameraOff={camera.turnCameraOff}
      />

      <RoomCameraDeviceControls devices={devices} disabled={controlsDisabled} />

      {camera.error ? <p className={styles.error} role="alert">{camera.error}</p> : null}

      <RoomCameraPreviews
        cameraEnabled={camera.cameraEnabled}
        localTrack={camera.localCameraTrack}
        remoteTracks={remoteCameraTracks}
      />
    </section>
  );
}
