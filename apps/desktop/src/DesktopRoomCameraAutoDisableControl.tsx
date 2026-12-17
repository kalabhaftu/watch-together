import { useEffect, useId, useState } from 'react';
import type { Room } from 'livekit-client';
import type { NetworkQualitySnapshot } from '../../../packages/contracts/network-quality';
import { useDesktopRoomCameraAutoDisable } from './useDesktopRoomCameraAutoDisable';

type DesktopRoomCameraAutoDisableControlProps = {
  room: Room | null;
  enabled: boolean;
  cameraEnabled: boolean;
  cameraStarting: boolean;
  estimate: NetworkQualitySnapshot;
  turnCameraOff: () => Promise<boolean>;
};

export function DesktopRoomCameraAutoDisableControl({
  room,
  enabled: roomSessionEnabled,
  cameraEnabled,
  cameraStarting,
  estimate,
  turnCameraOff,
}: DesktopRoomCameraAutoDisableControlProps) {
  const descriptionId = useId();
  const [setting, setSetting] = useState<{ room: Room | null; enabled: boolean }>({ room, enabled: false });
  const enabled = setting.room === room && setting.enabled;
  const estimateSupported = estimate.state !== 'unsupported';
  const status = useDesktopRoomCameraAutoDisable({
    enabled: enabled && roomSessionEnabled,
    cameraEnabled,
    estimate,
    suspended: cameraStarting,
    turnCameraOff,
  });

  useEffect(() => {
    if (!estimateSupported) {
      setSetting((current) => current.room === room && current.enabled
        ? { room, enabled: false }
        : current);
    }
  }, [estimateSupported, room]);

  return (
    <div className="desktop-room-camera-auto-disable">
      <label className="desktop-room-share-audio-option">
        <input
          type="checkbox"
          checked={enabled}
          disabled={!roomSessionEnabled || cameraStarting || !estimateSupported}
          onChange={(event) => setSetting({ room, enabled: event.currentTarget.checked })}
          aria-describedby={descriptionId}
        />
        <span>
          Automatically turn the camera off on a very poor connection
          <small id={descriptionId} className="field-hint">
            {estimate.state === 'unsupported'
              ? 'This WebView does not report the connection estimate needed for automatic camera shutoff.'
              : 'Optional for this room session. It waits 15 seconds and never turns the camera back on. The download estimate is only a rough proxy for upload capacity.'}
          </small>
        </span>
      </label>
      <p className="desktop-room-camera-auto-disable-status" role="status" aria-live="polite">{status}</p>
    </div>
  );
}
