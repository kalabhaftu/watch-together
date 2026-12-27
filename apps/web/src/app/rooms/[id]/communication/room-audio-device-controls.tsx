'use client';
import { ThemeSelect } from '../../../ui/theme-select';


import { useId } from 'react';
import type { Room } from 'livekit-client';
import styles from './room-audio-devices.module.css';
import { useRoomAudioDevices } from './use-room-audio-devices';

type DeviceKind = 'microphone' | 'speaker';

function deviceLabel(device: MediaDeviceInfo, kind: DeviceKind, index: number) {
  const label = device.label.trim();
  if (label) return label;
  return `${kind === 'microphone' ? 'Microphone' : 'Speaker'} ${index + 1}`;
}

export function RoomAudioDeviceControls({ room }: { room: Room }) {
  const id = useId();
  const devices = useRoomAudioDevices(room);
  const microphoneId = `${id}-microphone`;
  const speakerId = `${id}-speaker`;

  return (
    <div className={styles.controls}>
      <div className={styles.field}>
        <label className={styles.label} htmlFor={microphoneId}>Microphone</label>
        <ThemeSelect
          className={styles.select}
          id={microphoneId}
          value={devices.activeInputDeviceId}
          onChange={(event) => void devices.selectInput(event.currentTarget.value)}
          disabled={devices.switchingInput || devices.inputDevices.length === 0}
          aria-busy={devices.switchingInput}
        >
          <option value="" disabled>
            {devices.inputDevices.length ? 'Choose a microphone' : 'No microphones found'}
          </option>
          {devices.inputDevices.map((device, index) => (
            <option key={`${device.deviceId}-${index}`} value={device.deviceId}>
              {deviceLabel(device, 'microphone', index)}
            </option>
          ))}
        </ThemeSelect>
      </div>

      {devices.supportsOutputSelection ? (
        <div className={styles.field}>
          <label className={styles.label} htmlFor={speakerId}>Speaker</label>
          <ThemeSelect
            className={styles.select}
            id={speakerId}
            value={devices.activeOutputDeviceId}
            onChange={(event) => void devices.selectOutput(event.currentTarget.value)}
            disabled={devices.switchingOutput || devices.outputDevices.length === 0}
            aria-busy={devices.switchingOutput}
          >
            <option value="" disabled>
              {devices.outputDevices.length ? 'Choose a speaker' : 'No speakers found'}
            </option>
            {devices.outputDevices.map((device, index) => (
              <option key={`${device.deviceId}-${index}`} value={device.deviceId}>
                {deviceLabel(device, 'speaker', index)}
              </option>
            ))}
          </ThemeSelect>
        </div>
      ) : (
        <p className={styles.note} role="status">
          Speaker selection isn’t supported in this browser.
        </p>
      )}

      {devices.error ? <p className={styles.error} role="alert">{devices.error}</p> : null}
    </div>
  );
}
