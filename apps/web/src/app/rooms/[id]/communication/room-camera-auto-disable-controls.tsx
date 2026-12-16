'use client';

import { useEffect, useId, useState } from 'react';
import type { NetworkQualitySnapshot } from '../../../media-playback/use-browser-network-estimate';
import styles from './room-camera-auto-disable-controls.module.css';
import { useRoomCameraAutoDisable } from './use-room-camera-auto-disable';

export function RoomCameraAutoDisableControls({
  cameraEnabled,
  estimate,
  suspended,
  turnCameraOff,
}: {
  cameraEnabled: boolean;
  estimate: NetworkQualitySnapshot;
  suspended: boolean;
  turnCameraOff: () => Promise<boolean | undefined>;
}) {
  const descriptionId = useId();
  const [enabled, setEnabled] = useState(false);
  const estimateSupported = estimate.state !== 'unsupported';
  const status = useRoomCameraAutoDisable({
    enabled,
    cameraEnabled,
    estimate,
    suspended,
    turnCameraOff,
  });

  useEffect(() => {
    if (!estimateSupported) setEnabled(false);
  }, [estimateSupported]);

  return (
    <div className={styles.control}>
      <label className={styles.label}>
        <input
          className={styles.checkbox}
          type="checkbox"
          checked={enabled}
          disabled={suspended || !estimateSupported}
          onChange={(event) => setEnabled(event.currentTarget.checked)}
          aria-describedby={descriptionId}
        />
        <span className={styles.copy}>
          <span>Automatically turn the camera off on a very poor connection</span>
          <small id={descriptionId}>
            {estimate.state === 'unsupported'
              ? 'This browser does not report the connection estimate needed for automatic camera shutoff.'
              : 'Optional, for this room session. It waits 15 seconds; the camera will never turn itself back on. The browser downlink estimate is only a rough proxy for upload capacity.'}
          </small>
        </span>
      </label>
      {status ? <p className={styles.status} role="status" aria-live="polite">{status}</p> : null}
    </div>
  );
}
