'use client';

import { useRef } from 'react';
import { useRoomPushToTalk } from './use-room-push-to-talk';
import styles from './room-microphone-controls.module.css';

type Props = {
  muted: boolean;
  disabled: boolean;
  onSetMuted: (muted: boolean) => Promise<boolean>;
  onToggleMute: () => Promise<boolean>;
};

export function RoomMicrophoneControls({ muted, disabled, onSetMuted, onToggleMute }: Props) {
  const pushToTalk = useRoomPushToTalk({ disabled, setMicrophoneMuted: onSetMuted });
  const activePointerRef = useRef<number | null>(null);

  const stopPointerHold = (pointerId: number) => {
    if (activePointerRef.current !== pointerId) return;
    activePointerRef.current = null;
    pushToTalk.stopHolding();
  };

  return (
    <div className={styles.controls} aria-label="Microphone controls">
      {pushToTalk.enabled ? (
        <>
          <button
            className="button-secondary"
            type="button"
            onClick={() => void pushToTalk.toggleMode()}
            disabled={disabled || pushToTalk.changingMode}
          >
            Disable push to talk
          </button>
          <button
            className={pushToTalk.held ? 'button-primary' : 'button-secondary'}
            type="button"
            disabled={disabled || pushToTalk.changingMode}
            aria-pressed={pushToTalk.held && !muted}
            aria-describedby="push-to-talk-help"
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0) return;
              event.preventDefault();
              activePointerRef.current = event.pointerId;
              try {
                event.currentTarget.setPointerCapture(event.pointerId);
              } catch {
                // The blur/visibility listeners still release the microphone if capture fails.
              }
              pushToTalk.startHolding();
            }}
            onPointerUp={(event) => stopPointerHold(event.pointerId)}
            onPointerLeave={(event) => stopPointerHold(event.pointerId)}
            onPointerCancel={(event) => stopPointerHold(event.pointerId)}
            onLostPointerCapture={(event) => stopPointerHold(event.pointerId)}
            onClick={(event) => {
              if (event.detail !== 0) return;
              if (pushToTalk.held) pushToTalk.stopHolding();
              else pushToTalk.startHolding();
            }}
            onBlur={() => {
              activePointerRef.current = null;
              pushToTalk.stopHolding();
            }}
          >
            {pushToTalk.pendingAction === 'unmuting' && muted
              ? 'Starting…'
              : pushToTalk.held && !muted
                ? 'Talking…'
                : 'Hold to talk'}
          </button>
          <p id="push-to-talk-help" className={styles.note} role="status" aria-live="polite">
            {pushToTalk.pendingAction === 'unmuting' && muted
              ? 'Turning the microphone on…'
              : pushToTalk.held && !muted
                ? 'Microphone on while held.'
                : pushToTalk.pendingAction === 'muting' && !muted
                  ? 'The microphone is still on while the mute request is pending…'
                  : muted
                    ? 'Microphone muted. Hold with mouse or touch; activate with keyboard or assistive controls to toggle talking.'
                    : 'The microphone is still on. Try muting again or leave voice.'}
          </p>
          {pushToTalk.muteFailed && !muted && !pushToTalk.held ? (
            <p className={styles.error} role="alert">The microphone is still on because muting failed.</p>
          ) : null}
        </>
      ) : (
        <>
          <button
            className="button-secondary"
            type="button"
            onClick={() => void onToggleMute()}
            disabled={disabled || pushToTalk.changingMode}
            aria-pressed={muted}
          >
            {muted ? 'Unmute microphone' : 'Mute microphone'}
          </button>
          <button
            className="button-secondary"
            type="button"
            onClick={() => void pushToTalk.toggleMode()}
            disabled={disabled || pushToTalk.changingMode}
          >
            Enable push to talk
          </button>
        </>
      )}
    </div>
  );
}
