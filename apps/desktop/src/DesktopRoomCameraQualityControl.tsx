import { useId } from 'react';
import {
  cameraCaptureQualityModes,
  type CameraCaptureQualityMode,
  type CameraCaptureQualityProfile,
} from '../../../packages/contracts/camera-capture-quality';
import { desktopRoomCaptureSettingsLabel } from './desktop-room-capture-settings';

type DesktopRoomCameraQualityControlProps = {
  mode: CameraCaptureQualityMode;
  profile: CameraCaptureQualityProfile;
  activeProfile: CameraCaptureQualityProfile | null;
  track: MediaStreamTrack | null;
  usingAccountDefault: boolean;
  disabled: boolean;
  onSelect: (mode: CameraCaptureQualityMode) => void;
};

export function DesktopRoomCameraQualityControl({
  mode,
  profile,
  activeProfile,
  track,
  usingAccountDefault,
  disabled,
  onSelect,
}: DesktopRoomCameraQualityControlProps) {
  const id = useId();

  return (
    <div className="desktop-room-camera-quality">
      <label htmlFor={id}>Camera quality</label>
      <select
        id={id}
        value={mode}
        onChange={(event) => onSelect(event.currentTarget.value as CameraCaptureQualityMode)}
        disabled={disabled}
      >
        {cameraCaptureQualityModes().map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
      <p className="field-hint">
        {activeProfile
          ? `Current camera capture targets ${activeProfile.label}. The device may choose different dimensions. The selected profile applies when you turn the camera on again.`
          : `The next camera capture targets ${profile.label}. The device may choose different dimensions.`}
        {usingAccountDefault ? ' This follows your account media-quality default.' : ' This choice overrides your account default for this room.'}
        {' '}Automatic uses an approximate WebView download estimate as a rough upload proxy. Your device may capture below the requested size.
      </p>
      <p className="field-hint" role="status">
        {desktopRoomCaptureSettingsLabel(track, 'Actual camera settings appear here after you turn the camera on.')}
      </p>
    </div>
  );
}
