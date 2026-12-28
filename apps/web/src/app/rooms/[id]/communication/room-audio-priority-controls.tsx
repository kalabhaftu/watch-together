'use client';

import type { useRoomAudioPriority } from './use-room-audio-priority';
import styles from './room-communication.module.css';

export function RoomAudioPriorityControls({ priority }: {
  priority: ReturnType<typeof useRoomAudioPriority>;
}) {
  return (
    <div>
      <label className={styles.toggle}>
        <input type="checkbox" checked={priority.enabled} disabled={!priority.supported}
          onChange={(event) => priority.setEnabled(event.currentTarget.checked)} />
        Prioritize voice on a poor connection
      </label>
      <p className={styles.callStatus}>
        {priority.supported
          ? 'Pauses incoming camera video after 15 seconds of poor estimates and restores it after 30 seconds of recovery. Screen sharing and your camera are unchanged.'
          : 'This browser does not provide the connection estimates needed for automatic camera pausing.'}
      </p>
      {priority.paused && <p className={styles.callStatus} role="status">Incoming cameras are paused to prioritize voice.</p>}
    </div>
  );
}
