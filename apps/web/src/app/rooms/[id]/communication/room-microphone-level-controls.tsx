'use client';

import { useId } from 'react';
import { useRoomMicrophoneLevel } from './use-room-microphone-level';
import styles from './room-participant-volume-controls.module.css';

export function RoomMicrophoneLevelControls({ control }: { control: ReturnType<typeof useRoomMicrophoneLevel> }) {
  const id = useId();
  const { level, available, error, changeLevel } = control;
  const percent = Math.round(level * 100);
  return (
    <div className={styles.section}>
      <div className={styles.heading}>
        <label className={styles.label} htmlFor={id}>
          <span>Microphone level</span><span className={styles.value}>{percent}%</span>
        </label>
        <p>Adjust how loudly others hear your microphone in this call.</p>
      </div>
      <input
        id={id}
        className={styles.slider}
        type="range"
        min="0"
        max="100"
        step="1"
        value={percent}
        disabled={!available}
        aria-valuetext={`${percent}% microphone level`}
        onChange={(event) => changeLevel(Number(event.currentTarget.value) / 100)}
      />
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
