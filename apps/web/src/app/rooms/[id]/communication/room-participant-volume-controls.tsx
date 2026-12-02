'use client';

import type { RoomAudioParticipant } from './use-room-audio';
import styles from './room-participant-volume-controls.module.css';

export function RoomParticipantVolumeControls({
  participants,
  volumes,
  onVolumeChange,
}: {
  participants: RoomAudioParticipant[];
  volumes: Readonly<Record<string, number>>;
  onVolumeChange: (participantId: string, volume: number) => void;
}) {
  if (participants.length === 0) return null;

  return (
    <section className={styles.section} aria-labelledby="room-participant-volume-title">
      <div className={styles.heading}>
        <h4 id="room-participant-volume-title">Participant volume</h4>
        <p>Adjust how loudly each room member sounds on this device.</p>
      </div>
      <ul className={styles.list}>
        {participants.map((participant) => {
          const volume = volumes[participant.identity] ?? 1;
          const volumePercent = Math.round(volume * 100);
          const inputId = `room-participant-volume-${participant.identity}`;
          return (
            <li className={styles.item} key={participant.identity}>
              <label className={styles.label} htmlFor={inputId}>
                <span>{participant.displayName}</span>
                <span className={styles.value}>{volumePercent}%</span>
              </label>
              <input
                id={inputId}
                className={styles.slider}
                type="range"
                min="0"
                max="100"
                step="1"
                value={volumePercent}
                aria-valuetext={`${volumePercent}% volume for ${participant.displayName}`}
                onChange={(event) => onVolumeChange(participant.identity, Number(event.currentTarget.value) / 100)}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
