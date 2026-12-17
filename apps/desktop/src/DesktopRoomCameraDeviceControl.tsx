import { useId } from 'react';

type DesktopRoomCameraDeviceControlProps = {
  devices: MediaDeviceInfo[];
  selectedDeviceId: string;
  error: string;
  disabled: boolean;
  onSelect: (deviceId: string) => void;
};

function cameraLabel(device: MediaDeviceInfo, index: number) {
  const label = device.label.trim();
  return label || `Camera ${index + 1}`;
}

export function DesktopRoomCameraDeviceControl({
  devices,
  selectedDeviceId,
  error,
  disabled,
  onSelect,
}: DesktopRoomCameraDeviceControlProps) {
  const id = useId();
  const selectedDeviceAvailable = selectedDeviceId === 'default' || devices.some((device) => device.deviceId === selectedDeviceId);

  return (
    <div className="desktop-room-camera-device">
      <label htmlFor={id}>Camera device</label>
      <select id={id} value={selectedDeviceId} onChange={(event) => onSelect(event.currentTarget.value)} disabled={disabled}>
        <option value="default">System default camera</option>
        {!selectedDeviceAvailable ? <option value={selectedDeviceId} disabled>Previously selected camera (unavailable)</option> : null}
        {devices.map((device, index) => (
          <option key={`${device.deviceId}-${index}`} value={device.deviceId}>
            {cameraLabel(device, index)}
          </option>
        ))}
      </select>
      {error ? <p className="desktop-room-voice-error" role="alert">{error}</p> : null}
      <p className="field-hint">Device names may appear after camera permission is granted. Selecting a camera does not turn it on.</p>
    </div>
  );
}
