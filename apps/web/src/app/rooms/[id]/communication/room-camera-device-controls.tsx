'use client';
import { ThemeSelect } from '../../../ui/theme-select';


import { useId } from 'react';
import styles from './room-camera-device-controls.module.css';
import type { useRoomCameraDevices } from './use-room-camera-devices';

type CameraDevices = ReturnType<typeof useRoomCameraDevices>;

function deviceLabel(device: MediaDeviceInfo, index: number) {
  if (device.deviceId === 'default' && !device.label.trim()) return 'System default camera';
  const label = device.label.trim();
  return label || `Camera ${index + 1}`;
}

export function RoomCameraDeviceControls({
  devices,
  disabled,
}: {
  devices: CameraDevices;
  disabled: boolean;
}) {
  const id = useId();
  const hasSelectedDevice = devices.devices.some((device) => device.deviceId === devices.activeDeviceId);
  const showUnavailable = Boolean(devices.activeDeviceId) && !hasSelectedDevice;

  return (
    <div className={styles.controls}>
      <label className={styles.label} htmlFor={`${id}-camera`}>Camera device</label>
      <ThemeSelect
        className={styles.select}
        id={`${id}-camera`}
        value={devices.activeDeviceId}
        onChange={(event) => void devices.selectDevice(event.currentTarget.value)}
        disabled={disabled || devices.switching || devices.devices.length === 0}
        aria-busy={devices.switching}
      >
        <option value="" disabled>
          {devices.devices.length ? 'Choose a camera' : 'No cameras found'}
        </option>
        {showUnavailable ? (
          <option value={devices.activeDeviceId} disabled>
            {devices.activeDeviceId === 'default' ? 'System default camera' : 'Previously selected camera (unavailable)'}
          </option>
        ) : null}
        {devices.devices.map((device, index) => (
          <option key={`${device.deviceId}-${index}`} value={device.deviceId}>
            {deviceLabel(device, index)}
          </option>
        ))}
      </ThemeSelect>
      {devices.error ? <p className={styles.error} role="alert">{devices.error}</p> : null}
    </div>
  );
}
