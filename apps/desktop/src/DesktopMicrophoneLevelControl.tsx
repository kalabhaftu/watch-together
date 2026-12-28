import { useId } from 'react';
import type { useDesktopMicrophoneLevel } from './useDesktopMicrophoneLevel';
import styles from './DesktopMicrophoneLevelControl.module.css';

export function DesktopMicrophoneLevelControl({ control, pushToTalkEnabled }: {
  control: ReturnType<typeof useDesktopMicrophoneLevel>;
  pushToTalkEnabled: boolean;
}) {
  const id = useId();
  const percent = Math.round(control.level * 100);
  return (
    <div className={styles.section}>
      <label className={styles.label} htmlFor={id}>
        <span>Microphone level</span><span>{percent}%</span>
      </label>
      <input id={id} className={styles.slider} type="range" min="0" max="100" step="1"
        value={percent} disabled={!control.available} aria-valuetext={`${percent}% microphone level`}
        onChange={(event) => control.changeLevel(Number(event.currentTarget.value) / 100)} />
      <p className="field-hint">{pushToTalkEnabled
        ? 'Microphone level is unavailable while push to talk is enabled.'
        : 'Adjust how loudly others hear your microphone in this room.'}</p>
      {control.error && <p className="desktop-room-voice-error" role="alert">{control.error}</p>}
    </div>
  );
}
