'use client';

import { HugeiconsIcon } from '@hugeicons/react';
import { Mic01Icon, MicOff01Icon } from '@hugeicons/core-free-icons';
import { useRef } from 'react';
import type { useRoomPushToTalk } from './use-room-push-to-talk';
import styles from './room-microphone-controls.module.css';

type Props = {
  muted: boolean;
  disabled: boolean;
  pushToTalk: ReturnType<typeof useRoomPushToTalk>;
  onToggleMute: () => Promise<boolean>;
};

export function RoomMicrophoneControls({ muted, disabled, pushToTalk, onToggleMute }: Props) {
  const activePointerRef = useRef<number | null>(null);

  const stopPointerHold = (pointerId: number) => {
    if (activePointerRef.current !== pointerId) return;
    activePointerRef.current = null;
    pushToTalk.stopHolding();
  };

  if (!pushToTalk.enabled)
    return (
      <button
        type="button"
        title={muted ? 'Unmute microphone' : 'Mute microphone'}
        onClick={() => void onToggleMute()}
        disabled={disabled || pushToTalk.changingMode}
        aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
        data-active={!muted}
      >
        <HugeiconsIcon icon={muted ? MicOff01Icon : Mic01Icon} size={20} aria-hidden />
        {muted ? 'Unmute' : 'Mute'}
      </button>
    );
  const label =
    pushToTalk.pendingAction === 'unmuting' && muted
      ? 'Starting…'
      : pushToTalk.held && !muted
        ? 'Talking…'
        : 'Hold to talk';
  return (
    <button
      data-active={pushToTalk.held && !muted}
      type="button"
      title={label}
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
      <HugeiconsIcon icon={muted ? MicOff01Icon : Mic01Icon} size={20} aria-hidden />
      {label}
    </button>
  );
}

export function PushToTalkStatus({ pushToTalk, muted }: Pick<Props, 'muted' | 'pushToTalk'>) {
  if (!pushToTalk.enabled) return null;
  return (
    <>
      <p id="push-to-talk-help" className={styles.note} role="status" aria-live="polite">
        {pushToTalk.pendingAction === 'unmuting' && muted
          ? 'Turning the microphone on…'
          : pushToTalk.held && !muted
            ? 'Microphone on while held.'
            : pushToTalk.pendingAction === 'muting' && !muted
              ? 'The microphone is still on while the mute request is pending…'
              : muted
                ? 'Hold to talk, or press Enter to toggle your mic.'
                : 'The microphone is still on. Try muting again or leave voice.'}
      </p>
      {pushToTalk.muteFailed && !muted && !pushToTalk.held ? (
        <p className={styles.error} role="alert">
          The microphone is still on because muting failed.
        </p>
      ) : null}
    </>
  );
}
