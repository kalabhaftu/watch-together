'use client';

import styles from './room-camera-quality-controls.module.css';
import { roomCameraQualityModes, type RoomCameraQualityMode, type RoomCameraQualityProfile } from './room-camera-quality-policy';

type Props = {
  mode: RoomCameraQualityMode;
  profile: RoomCameraQualityProfile;
  applying: boolean;
  error: string;
  disabled: boolean;
  onModeChange: (mode: RoomCameraQualityMode) => void;
};

export function RoomCameraQualityControls({ mode, profile, applying, error, disabled, onModeChange }: Props) {
  return (
    <div className={styles.controls}>
      <label className={styles.label} htmlFor="room-camera-quality">Camera quality</label>
      <select
        id="room-camera-quality"
        className={styles.select}
        value={mode}
        onChange={(event) => onModeChange(event.target.value as RoomCameraQualityMode)}
        disabled={disabled}
      >
        {roomCameraQualityModes().map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
      <p className={styles.note} role="status" aria-live="polite">
        {applying
          ? 'Updating camera capture…'
          : `Camera capture requests up to ${profile.label}. Automatic mode uses an approximate browser download estimate as a proxy, not an upload measurement.`}
      </p>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
    </div>
  );
}
