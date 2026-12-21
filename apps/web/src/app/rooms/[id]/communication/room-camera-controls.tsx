'use client';

import type { Room } from 'livekit-client';
import { HugeiconsIcon } from '@hugeicons/react';
import { Video01Icon, VideoOffIcon } from '@hugeicons/core-free-icons';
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

export function useRoomCameraControls({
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

  return {
    camera,
    remoteCameraTracks,
    devices,
    quality,
    controlsDisabled,
    cameraToggleDisabled,
    qualityDisabled,
    toggleCamera,
  };
}

type CameraControls = ReturnType<typeof useRoomCameraControls>;

export function CameraButton({ controls, reconnecting }: { controls: CameraControls; reconnecting: boolean }) {
  const { camera, cameraToggleDisabled, toggleCamera } = controls;
  const label = camera.cameraEnabled ? 'Stop camera' : 'Start camera for the room';
  return (
    <button
      type="button"
      onClick={() => void toggleCamera()}
      disabled={cameraToggleDisabled || (reconnecting && !camera.cameraEnabled)}
      title={camera.switchingCamera ? 'Updating camera…' : label}
      aria-label={label}
      aria-pressed={camera.cameraEnabled}
      aria-busy={cameraToggleDisabled}
      data-active={camera.cameraEnabled}
    >
      <HugeiconsIcon icon={camera.cameraEnabled ? Video01Icon : VideoOffIcon} size={20} aria-hidden />
      {camera.switchingCamera ? 'Updating…' : camera.cameraEnabled ? 'Stop camera' : 'Start camera'}
    </button>
  );
}

export function CameraFeeds({ controls }: { controls: CameraControls }) {
  const { camera, remoteCameraTracks } = controls;
  return (
    <>
      {camera.error && (
        <p className={styles.error} role="alert">
          {camera.error}
        </p>
      )}
      <RoomCameraPreviews
        cameraEnabled={camera.cameraEnabled}
        localTrack={camera.localCameraTrack}
        remoteTracks={remoteCameraTracks}
      />
    </>
  );
}

export function CameraSettings({ controls }: { controls: CameraControls }) {
  const { camera, quality, qualityDisabled, devices, controlsDisabled } = controls;
  return (
    <div className={styles.section}>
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
    </div>
  );
}
