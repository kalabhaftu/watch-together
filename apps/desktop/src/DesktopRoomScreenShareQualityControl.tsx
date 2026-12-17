import { useId } from 'react';
import {
  screenShareQualityModes,
  type ScreenShareQualityMode,
  type ScreenShareQualityProfile,
} from '../../../packages/contracts/screen-share-quality';
import { desktopRoomCaptureSettingsLabel } from './desktop-room-capture-settings';

type DesktopRoomScreenShareQualityControlProps = {
  mode: ScreenShareQualityMode;
  profile: ScreenShareQualityProfile;
  captureProfile: ScreenShareQualityProfile | null;
  track: MediaStreamTrack | null;
  usingAccountDefault: boolean;
  disabled: boolean;
  onSelect: (mode: ScreenShareQualityMode) => void;
};

export function DesktopRoomScreenShareQualityControl({
  mode,
  profile,
  captureProfile,
  track,
  usingAccountDefault,
  disabled,
  onSelect,
}: DesktopRoomScreenShareQualityControlProps) {
  const id = useId();
  const currentProfile = captureProfile ?? profile;

  return (
    <div className="desktop-room-screen-quality">
      <label htmlFor={id}>Screen-share quality</label>
      <select
        id={id}
        value={mode}
        onChange={(event) => onSelect(event.currentTarget.value as ScreenShareQualityMode)}
        disabled={disabled}
      >
        {screenShareQualityModes().map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
      <p className="field-hint">
        {captureProfile
          ? `This preview/share targets ${currentProfile.height}p at ${currentProfile.maxFrameRate} fps. The profile is fixed until you stop sharing.`
          : `The next capture targets ${currentProfile.height}p at ${currentProfile.maxFrameRate} fps.`}
        {usingAccountDefault ? ' This follows your account media-quality default.' : ' This choice overrides your account default for this room.'}
        {` Encoder caps: ${Math.round(currentProfile.maxBitrate / 1000)} Kbps and ${currentProfile.maxFrameRate} fps.`}
        {' '}Automatic uses an approximate WebView download estimate as a rough upload proxy; actual capture and network use may differ.
      </p>
      <p className="field-hint" role="status">
        {desktopRoomCaptureSettingsLabel(track, 'Actual display settings appear here after you choose a screen.')}
      </p>
    </div>
  );
}
