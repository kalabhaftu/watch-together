'use client';
import { ThemeSelect } from '../../../ui/theme-select';


import { useId } from 'react';
import styles from './room-screen-share-quality-controls.module.css';
import {
  roomScreenShareQualityModes,
  usesSafari17ScreenCaptureFallback,
  type RoomScreenShareQualityMode,
  type RoomScreenShareQualityProfile,
} from './room-screen-share-quality-policy';

function actualCaptureLabel(settings: MediaTrackSettings | null) {
  if (!settings) return 'Actual capture settings appear after choosing a screen.';
  const dimensions = settings.width && settings.height ? `${settings.width} × ${settings.height}` : '';
  const frameRate = settings.frameRate ? `${Math.round(settings.frameRate)} fps` : '';
  const actual = [dimensions, frameRate].filter(Boolean).join(' · ');
  return actual ? `Actual capture: ${actual}.` : 'The browser did not report actual capture dimensions.';
}

export function RoomScreenShareQualityControls({
  mode,
  profile,
  settings,
  usingAccountDefault,
  disabled,
  accountQualityReady,
  onModeChange,
}: {
  mode: RoomScreenShareQualityMode;
  profile: RoomScreenShareQualityProfile;
  settings: MediaTrackSettings | null;
  usingAccountDefault: boolean;
  disabled: boolean;
  accountQualityReady: boolean;
  onModeChange: (mode: RoomScreenShareQualityMode) => void;
}) {
  const id = useId();

  return (
    <div className={styles.controls}>
      <label className={styles.label} htmlFor={id}>Screen-share quality</label>
      <ThemeSelect
        id={id}
        className={styles.select}
        value={mode}
        onChange={(event) => onModeChange(event.currentTarget.value as RoomScreenShareQualityMode)}
        disabled={disabled}
      >
        {roomScreenShareQualityModes().map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </ThemeSelect>
      <p className={styles.note} role="status" aria-live="polite">
        {profile.label} targets {profile.targetLabel} with a maximum encoder bitrate of {Math.round(profile.maxBitrate / 1000)} Kbps. Browser and display limits may produce different capture settings.
        {mode === 'automatic' ? ' Automatic uses an approximate download estimate as a proxy for outgoing capacity.' : ''}
        {usesSafari17ScreenCaptureFallback() ? ' Safari 17 and iOS 17+ use browser-default capture dimensions to avoid a known low-resolution issue; the encoding cap still applies.' : ''}
        {usingAccountDefault ? ' This follows your account’s default media quality; changing it here overrides the default for this room.' : ''}
        {!accountQualityReady ? ' Loading your account media quality default…' : ''}
        {disabled ? ' Stop sharing or cancel this preview to choose another profile.' : ''}
      </p>
      <p className={styles.actual} role="status">{actualCaptureLabel(settings)}</p>
    </div>
  );
}
