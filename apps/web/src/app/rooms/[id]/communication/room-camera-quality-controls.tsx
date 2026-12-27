'use client';
import { ThemeSelect } from '../../../ui/theme-select';


import { useId } from 'react';
import styles from './room-camera-quality-controls.module.css';
import { roomCameraQualityModes, type RoomCameraQualityMode, type RoomCameraQualityProfile } from './room-camera-quality-policy';

type Props = {
  mode: RoomCameraQualityMode;
  profile: RoomCameraQualityProfile;
  usingAccountDefault: boolean;
  applying: boolean;
  error: string;
  disabled: boolean;
  onModeChange: (mode: RoomCameraQualityMode) => void;
};

export function RoomCameraQualityControls({ mode, profile, usingAccountDefault, applying, error, disabled, onModeChange }: Props) {
  const id = useId();
  return (
    <div className={styles.controls}>
      <label className={styles.label} htmlFor={id}>Camera quality</label>
      <ThemeSelect
        id={id}
        className={styles.select}
        value={mode}
        onChange={(event) => onModeChange(event.target.value as RoomCameraQualityMode)}
        disabled={disabled}
      >
        {roomCameraQualityModes().map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </ThemeSelect>
      <p className={styles.note} role="status" aria-live="polite">
        {applying
          ? 'Updating camera capture…'
          : `Camera capture targets ${profile.label}. The browser may choose different dimensions. Automatic mode uses an approximate browser download estimate as a rough upload proxy, not a measurement.`}
        {usingAccountDefault ? ' This follows your account’s default media quality; changing it here overrides the default for this room.' : ''}
      </p>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
    </div>
  );
}
